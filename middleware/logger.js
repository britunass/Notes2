const { query } = require('../config/db');

async function logger(req, res, next) {
    const startTime = Date.now();
    const method = req.method;
    const url = req.originalUrl;
    const ip = req.ip;

    res.locals.logsUnavailable = false;

    console.log(`[${new Date().toLocaleString('ru-RU')}] ${method} ${url}`);

    try {
        await query(
            `INSERT INTO request_logs
            (method, url, ip, user_id, status_code)
            VALUES ($1, $2, $3, $4, $5)`,
            [
                method,
                url,
                ip,
                req.session?.user?.id || null,
                null
            ]
        );

        res.on('finish', () => {
            const duration = Date.now() - startTime;
            console.log(
                `Запрос завершён: ${res.statusCode}, ${duration} мс`
            );
        });

        return next();
    } catch (error) {
        console.error('Ошибка записи журнала — действия заблокированы:', error.message);
        res.locals.logsUnavailable = true;
        return next();
    }
}

module.exports = logger;