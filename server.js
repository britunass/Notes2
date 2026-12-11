
require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

const { pool } = require('./config/db');

const logger = require('./middleware/logger');
const { setUser } = require('./middleware/auth');
const { notFound, errorHandler } =
    require('./middleware/errorHandler');

// Маршруты
const authRoutes = require('./routes/auth');
const notesRoutes = require('./routes/notes');
const logsRoutes = require('./routes/logs');

// Настройка EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Обработка данных форм и JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Настройка пользовательских сессий
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60,
        sameSite: 'lax'
    }
}));

// Передача пользователя в EJS
app.use(setUser);

// Логирование запросов
app.use(logger);

// Подключение статических файлов
app.use(express.static(path.join(__dirname, 'public')));

// Проверка соединения с PostgreSQL
app.get('/test-db', async (req, res, next) => {
    try {
        const result = await pool.query('SELECT NOW() AS current_time');

        res.send(`
            <h1>Подключение успешно!</h1>
            <p>PostgreSQL работает.</p>
            <p>${result.rows[0].current_time}</p>
            <p><a href="/">Перейти к приложению</a></p>
        `);
    } catch (error) {
        next(error);
    }
});

// Подключение маршрутов
app.use('/', authRoutes);
app.use('/', notesRoutes);
app.use('/', logsRoutes);

// Обработка ошибок 404 и 500
app.use(notFound);
app.use(errorHandler);

// Запуск сервера
app.listen(PORT, () => {
    console.log('================================');
    console.log('Notes — приложение запущено');
    console.log(`Адрес: http://localhost:${PORT}`);
    console.log('База данных: PostgreSQL');
    console.log('Шаблонизатор: EJS');
    console.log('================================');
});
