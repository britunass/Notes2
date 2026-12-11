
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

// Проверка подключения к базе данных
pool.on('connect', () => {
    console.log('Установлено соединение с PostgreSQL');
});

pool.on('error', (err) => {
    console.error('Ошибка PostgreSQL:', err.message);
});

// Универсальная функция выполнения SQL-запросов
async function query(text, params) {
    return pool.query(text, params);
}

module.exports = {
    pool,
    query
};
