
const sanitizeHtml = require('sanitize-html');

async function renderMarkdown(content) {
    const { marked } = await import('marked');

    const html = marked.parse(content || '');

    return sanitizeHtml(html);
}

module.exports = renderMarkdown;
