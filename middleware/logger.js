
const { query } = require('../config/db');

function logger(req, res, next) {
    const startTime = Date.now();

    const method = req.method;
    const url = req.originalUrl;
    const ip = req.ip;

    // Вывод информации о запросе в консоль
    console.log(`[${new Date().toLocaleString('ru-RU')}] ${method} ${url}`);

    // Сохраняем информацию после завершения ответа
    res.on('finish', async () => {
        const duration = Date.now() - startTime;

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
                    res.statusCode
                ]
            );

            console.log(
                `Запрос завершён: ${res.statusCode}, ${duration} мс`
            );
        } catch (error) {
            console.error('Ошибка записи журнала:', error.message);
        }
    });

    next();
}

module.exports = logger;
