const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { query } = require('../config/db');

// Проверка авторизации
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.redirect('/login');
    }

    next();
}

// Передача пользователя в EJS-шаблоны
function setUser(req, res, next) {
    res.locals.user = req.session.user || null;
    next();
}

// Страница регистрации
router.get('/register', (req, res) => {
    res.render('register', {
        title: 'Регистрация',
        error: null,
        values: {}
    });
});

// Обработка регистрации
router.post('/register', async (req, res, next) => {
    if (res.locals.logsUnavailable) {
        return res.status(503).render('register', {
            title: 'Регистрация',
            error: 'Действие заблокировано: недоступна таблица журнала.',
            values: { username: (req.body.username || '').trim() }
        });
    }

    try {
        const username = (req.body.username || '').trim();
        const password = req.body.password || '';
        const confirmPassword = req.body.confirmPassword || '';

        if (username.length < 3 || username.length > 20) {
            return res.status(400).render('register', {
                title: 'Регистрация',
                error: 'Логин должен содержать от 3 до 20 символов.',
                values: { username }
            });
        }

        if (password.length < 8 || password.length > 20) {
            return res.status(400).render('register', {
                title: 'Регистрация',
                error: 'Пароль должен содержать от 8 до 20 символов.',
                values: { username }
            });
        }

        if (confirmPassword.length > 20) {
            return res.status(400).render('register', {
                title: 'Регистрация',
                error: 'Повтор пароля не должен превышать 20 символов.',
                values: { username }
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).render('register', {
                title: 'Регистрация',
                error: 'Пароли не совпадают.',
                values: { username }
            });
        }

        const existingUser = await query(
            'SELECT id FROM users WHERE username = $1',
            [username]
        );

        if (existingUser.rows.length > 0) {
            return res.status(400).render('register', {
                title: 'Регистрация',
                error: 'Пользователь с таким логином уже существует.',
                values: { username }
            });
        }

        // Создаём хеш пароля
        const passwordHash = await bcrypt.hash(password, 12);

        const result = await query(
            `INSERT INTO users (username, password_hash)
             VALUES ($1, $2)
             RETURNING id, username`,
            [username, passwordHash]
        );

        const user = result.rows[0];

        req.session.regenerate((error) => {
            if (error) return next(error);

            req.session.user = {
                id: user.id,
                username: user.username
            };

            req.session.save((saveError) => {
                if (saveError) return next(saveError);
                res.redirect('/');
            });
        });

    } catch (error) {
        next(error);
    }
});

// Страница входа
router.get('/login', (req, res) => {
    res.render('login', {
        title: 'Вход',
        error: null
    });
});

// Обработка входа
router.post('/login', async (req, res, next) => {
    if (res.locals.logsUnavailable) {
        return res.status(503).render('login', {
            title: 'Вход',
            error: 'Действие заблокировано: недоступна таблица журнала.'
        });
    }

    try {
        const username = (req.body.username || '').trim();
        const password = req.body.password || '';

        if (username.length > 20 || password.length > 20) {
            return res.status(401).render('login', {
                title: 'Вход',
                error: 'Неверный логин или пароль.'
            });
        }

        const result = await query(
            'SELECT id, username, password_hash FROM users WHERE username = $1',
            [username]
        );

        if (result.rows.length === 0 || !result.rows[0].password_hash) {
            return res.status(401).render('login', {
                title: 'Вход',
                error: 'Неверный логин или пароль.'
            });
        }

        const user = result.rows[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).render('login', {
                title: 'Вход',
                error: 'Неверный логин или пароль.'
            });
        }

        req.session.regenerate((error) => {
            if (error) return next(error);

            req.session.user = {
                id: user.id,
                username: user.username
            };

            req.session.save((saveError) => {
                if (saveError) return next(saveError);
                res.redirect('/');
            });
        });

    } catch (error) {
        next(error);
    }
});

// Выход
router.post('/logout', (req, res, next) => {
    if (res.locals.logsUnavailable) {
        return res.status(503).render('login', {
            title: 'Вход',
            error: 'Действие заблокировано: недоступна таблица журнала.'
        });
    }

    req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie('connect.sid');
        res.redirect('/login');
    });
});

module.exports = router;
module.exports.requireAuth = requireAuth;
module.exports.setUser = setUser;