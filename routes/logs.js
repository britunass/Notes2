
const express = require('express');
const router = express.Router();

const { query } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

// Просмотр журнала запросов
router.get('/logs', requireAuth, async (req, res, next) => {
    try {
        const result = await query(
            `SELECT
                request_logs.*,
                users.username
             FROM request_logs
             LEFT JOIN users ON request_logs.user_id = users.id
             ORDER BY request_logs.created_at DESC
             LIMIT 200`
        );

        res.render('logs', {
            logs: result.rows
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
