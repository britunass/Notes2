
const express = require('express');
const router = express.Router();

const { pool, query } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const renderMarkdown = require('../utils/markdown');

// Проверка корректности ID
function isValidId(id) {
    return /^\d+$/.test(String(id)) && Number(id) > 0;
}

// Получение заметки по ID независимо от владельца
async function getNoteById(id) {
    if (!isValidId(id)) {
        return null;
    }

    const result = await query(
        `SELECT
            n.*,
            COALESCE(
                array_agg(t.name ORDER BY t.name)
                FILTER (WHERE t.name IS NOT NULL),
                ARRAY[]::varchar[]
            ) AS tags
         FROM notes n
         LEFT JOIN note_tags nt ON n.id = nt.note_id
         LEFT JOIN tags t ON nt.tag_id = t.id
         WHERE n.id = $1
         GROUP BY n.id`,
        [id]
    );

    return result.rows[0] || null;
}

// Проверка владельца заметки
function isNoteOwner(note, userId) {
    return Number(note.user_id) === Number(userId);
}

// Преобразование строки тегов в массив
function parseTags(tags) {
    if (!tags) {
        return [];
    }

    return [...new Set(
        String(tags)
            .split(',')
            .map(tag => tag.trim().toLowerCase())
            .filter(Boolean)
    )].slice(0, 20);
}

// Добавление тегов к заметке
async function saveTags(client, noteId, tags) {
    for (const name of tags) {
        const tagResult = await client.query(
            `INSERT INTO tags (name)
             VALUES ($1)
             ON CONFLICT (name)
             DO UPDATE SET name = EXCLUDED.name
             RETURNING id`,
            [name]
        );

        await client.query(
            `INSERT INTO note_tags (note_id, tag_id)
             VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [noteId, tagResult.rows[0].id]
        );
    }
}

// Главная страница: только заметки текущего пользователя
router.get('/', requireAuth, async (req, res, next) => {
    try {
        const result = await query(
            `SELECT
                n.*,
                COALESCE(
                    array_agg(t.name ORDER BY t.name)
                    FILTER (WHERE t.name IS NOT NULL),
                    ARRAY[]::varchar[]
                ) AS tags
             FROM notes n
             LEFT JOIN note_tags nt ON n.id = nt.note_id
             LEFT JOIN tags t ON nt.tag_id = t.id
             WHERE n.user_id = $1
             GROUP BY n.id
             ORDER BY n.updated_at DESC`,
            [req.session.user.id]
        );

        res.render('index', {
            title: 'Мои заметки',
            notes: result.rows
        });
    } catch (error) {
        next(error);
    }
});

// Просмотр заметки
router.get('/item/:id', requireAuth, async (req, res, next) => {
    try {
        const note = await getNoteById(req.params.id);

        if (!note) {
            return res.status(404).render('404');
        }

        if (!isNoteOwner(note, req.session.user.id)) {
            return res.status(403).render('403');
        }

        // Преобразование Markdown в HTML
        note.htmlContent = await renderMarkdown(note.content);

        res.render('item', { note });
    } catch (error) {
        next(error);
    }
});

// Страница добавления заметки
router.get('/add', requireAuth, (req, res) => {
    res.render('add', {
        title: 'Добавить заметку',
        error: null,
        values: {}
    });
});

// Добавление заметки
router.post('/add', requireAuth, async (req, res, next) => {
    const title = (req.body.title || '').trim();
    const content = req.body.content || '';
    const tags = parseTags(req.body.tags);

    if (!title) {
        return res.status(400).render('add', {
            title: 'Добавить заметку',
            error: 'Введите название заметки.',
            values: {
                title,
                content,
                tags: req.body.tags || ''
            }
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query('BEGIN');

        const result = await client.query(
            `INSERT INTO notes (title, content, user_id)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [title, content, req.session.user.id]
        );

        const noteId = result.rows[0].id;

        await saveTags(client, noteId, tags);

        await client.query('COMMIT');

        res.redirect(`/item/${noteId}`);
    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => {});
        }

        next(error);
    } finally {
        if (client) {
            client.release();
        }
    }
});

// Страница редактирования заметки
router.get('/edit/:id', requireAuth, async (req, res, next) => {
    try {
        const note = await getNoteById(req.params.id);

        if (!note) {
            return res.status(404).render('404');
        }

        if (!isNoteOwner(note, req.session.user.id)) {
            return res.status(403).render('403');
        }

        res.render('edit', {
            title: 'Редактировать заметку',
            note,
            error: null
        });
    } catch (error) {
        next(error);
    }
});

// Сохранение изменений заметки
router.post('/edit/:id', requireAuth, async (req, res, next) => {
    const title = (req.body.title || '').trim();
    const content = req.body.content || '';
    const tags = parseTags(req.body.tags);

    let client;

    try {
        const existingNote = await getNoteById(req.params.id);

        if (!existingNote) {
            return res.status(404).render('404');
        }

        if (!isNoteOwner(existingNote, req.session.user.id)) {
            return res.status(403).render('403');
        }

        if (!title) {
            return res.status(400).render('edit', {
                title: 'Редактировать заметку',
                note: {
                    ...existingNote,
                    title,
                    content,
                    tags
                },
                error: 'Введите название заметки.'
            });
        }

        client = await pool.connect();

        await client.query('BEGIN');

        const updateResult = await client.query(
            `UPDATE notes
             SET title = $1,
                 content = $2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3 AND user_id = $4`,
            [title, content, req.params.id, req.session.user.id]
        );

        if (updateResult.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(403).render('403');
        }

        // Удаление старых связей с тегами
        await client.query(
            'DELETE FROM note_tags WHERE note_id = $1',
            [req.params.id]
        );

        // Сохранение новых тегов
        await saveTags(client, req.params.id, tags);

        await client.query('COMMIT');

        res.redirect(`/item/${req.params.id}`);
    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => {});
        }

        next(error);
    } finally {
        if (client) {
            client.release();
        }
    }
});

// Удаление заметки
router.post('/delete/:id', requireAuth, async (req, res, next) => {
    try {
        const note = await getNoteById(req.params.id);

        if (!note) {
            return res.status(404).render('404');
        }

        if (!isNoteOwner(note, req.session.user.id)) {
            return res.status(403).render('403');
        }

        await query(
            `DELETE FROM notes
             WHERE id = $1 AND user_id = $2`,
            [req.params.id, req.session.user.id]
        );

        res.redirect('/');
    } catch (error) {
        next(error);
    }
});

module.exports = router;
