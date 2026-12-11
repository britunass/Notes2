
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.redirect('/login');
    }

    next();
}

function setUser(req, res, next) {
    res.locals.user = req.session.user || null;
    next();
}

module.exports = {
    requireAuth,
    setUser
};
