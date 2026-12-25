var lunrIndex;
var pagesIndex;
var pagesByUri;
var indexRequest;

function searchIndexUrl() {
    return baseurl.replace(/\/?$/, '/') + 'index.json';
}

// Lunr splits on spaces but does not split Chinese words. Index adjacent Han
// characters so a query also finds a phrase inside a longer title or sentence.
function expandHan(text) {
    return String(text || '').replace(/[\u3400-\u9fff]+/g, function (run) {
        var terms = [];
        for (var i = 0; i < run.length; i++) {
            terms.push(run.charAt(i));
            if (i + 1 < run.length) terms.push(run.slice(i, i + 2));
        }
        return ' ' + terms.join(' ') + ' ';
    });
}

function queryTerms(text) {
    var runs = String(text || '').match(/[\u3400-\u9fff]+|[a-z0-9]+/gi) || [];
    var terms = [];
    runs.forEach(function (run) {
        if (/^[\u3400-\u9fff]+$/.test(run)) {
            if (run.length === 1) terms.push({ value: run, latin: false });
            for (var i = 0; i + 1 < run.length; i++) {
                terms.push({ value: run.slice(i, i + 2), latin: false });
            }
        } else {
            terms.push({ value: run.toLowerCase(), latin: true });
        }
    });
    return terms;
}

function buildIndex(index) {
    pagesIndex = index;
    pagesByUri = {};
    lunrIndex = lunr(function () {
        this.ref('uri');
        this.field('title', { boost: 15 });
        this.field('tags', { boost: 10 });
        this.field('content', { boost: 5 });
        this.pipeline.remove(lunr.trimmer);
        this.pipeline.remove(lunr.stemmer);
        this.searchPipeline.remove(lunr.trimmer);
        this.searchPipeline.remove(lunr.stemmer);

        pagesIndex.forEach(function (page) {
            pagesByUri[page.uri] = page;
            this.add({
                uri: page.uri,
                title: expandHan(page.title),
                tags: expandHan((page.tags || []).join(' ')),
                content: expandHan(page.content)
            });
        }, this);
    });
}

function ensureIndex(done) {
    if (lunrIndex) return done(true);
    if (!indexRequest) {
        indexRequest = $.getJSON(searchIndexUrl())
            .done(buildIndex)
            .fail(function (_, status, error) {
                console.error('Error getting Hugo index file:', status, error);
                indexRequest = null;
            });
    }
    indexRequest.done(function () { done(Boolean(lunrIndex)); })
        .fail(function () { done(false); });
}

function search(query) {
    var terms = queryTerms(query);
    if (!lunrIndex || !terms.length) return [];
    return lunrIndex.query(function (builder) {
        terms.forEach(function (term) {
            builder.term(term.value, {
                presence: lunr.Query.presence.REQUIRED,
                wildcard: term.latin ? lunr.Query.wildcard.TRAILING : lunr.Query.wildcard.NONE
            });
        });
    }).slice(0, 10).map(function (result) {
        return pagesByUri[result.ref];
    });
}

$(function () {
    new autoComplete({
        selector: $('#search-by').get(0),
        minChars: 2,
        source: function (term, response) {
            ensureIndex(function (ready) {
                response(ready ? search(term) : []);
            });
        },
        renderItem: function (item, term) {
            var content = item.content || '';
            var start = content.toLowerCase().indexOf(term.toLowerCase());
            var context = start < 0 ? content.slice(0, 80) :
                content.slice(Math.max(0, start - 35), start + term.length + 45);
            var suggestion = document.createElement('div');
            var excerpt = document.createElement('div');
            suggestion.className = 'autocomplete-suggestion';
            suggestion.setAttribute('data-uri', item.uri);
            suggestion.setAttribute('data-val', item.title);
            suggestion.textContent = '» ' + item.title;
            excerpt.className = 'context';
            excerpt.textContent = context;
            suggestion.appendChild(excerpt);
            return suggestion.outerHTML;
        },
        onSelect: function (_, __, item) {
            location.href = item.getAttribute('data-uri');
        }
    });
});
