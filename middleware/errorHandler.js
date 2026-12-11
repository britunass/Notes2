
function notFound(req, res, next) {
    res.status(404).render('404');
}

function errorHandler(err, req, res, next) {
    console.error('Ошибка приложения:', err);

    if (res.headersSent) {
        return next(err);
    }

    const statusCode = err.status || err.statusCode || 500;

    if (statusCode === 403) {
        return res.status(403).render('403');
    }

    res.status(500).render('500', {
        error: process.env.NODE_ENV === 'production'
            ? 'Внутренняя ошибка сервера'
            : err.message
    });
}

module.exports = {
    notFound,
    errorHandler
};
