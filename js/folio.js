(function () {
  'use strict';

  var STORAGE_THEME = 'cn-theme';
  var STORAGE_COLLAPSED = 'cn-sidebar-collapsed';
  var STORAGE_VISITED = 'cn-visited';

  var body = document.body;
  var root = document.documentElement;
  var toastTimer = null;

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function showToast(msg) {
    var el = document.getElementById('cn-toast');
    if (!el || !msg) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2000);
  }

  function copyText(text, done) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    if (done) done();
  }

  /* -------------------------------------------------------------------------
     1. Theme Manager (Light / Dark + Utterances sync)
     ------------------------------------------------------------------------- */
  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncUtterancesTheme(theme) {
    var frame = document.querySelector('.utterances-frame');
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage(
        { type: 'set-theme', theme: theme === 'dark' ? 'github-dark' : 'github-light' },
        'https://utteranc.es'
      );
    }
  }

  function initTheme() {
    var btns = document.querySelectorAll('[data-theme-toggle]');
    function updateBtns(theme) {
      btns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(theme === 'dark'));
      });
    }
    updateBtns(currentTheme());

    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = currentTheme() === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        safeSet(STORAGE_THEME, next);
        updateBtns(next);
        syncUtterancesTheme(next);
      });
    });

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (e) {
        if (!safeGet(STORAGE_THEME)) {
          var next = e.matches ? 'dark' : 'light';
          root.setAttribute('data-theme', next);
          updateBtns(next);
          syncUtterancesTheme(next);
        }
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    }
  }

  /* -------------------------------------------------------------------------
     2. Sidebar Drawer, Collapse, Tree Toggles & Visited History
     ------------------------------------------------------------------------- */
  function initSidebar() {
    var openBtns = document.querySelectorAll('[data-drawer-open]');
    var closeBtns = document.querySelectorAll('[data-drawer-close]');
    var collapseBtn = document.querySelector('[data-sidebar-collapse]');

    // Normalize initial collapsed class from <head>
    if (root.classList.contains('cn-sidebar-collapsed-init')) {
      body.classList.add('cn-sidebar-collapsed');
      root.classList.remove('cn-sidebar-collapsed-init');
      if (collapseBtn) collapseBtn.setAttribute('aria-expanded', 'false');
    }

    function setDrawer(open) {
      body.classList.toggle('cn-drawer-open', open);
      openBtns.forEach(function (b) { b.setAttribute('aria-expanded', String(open)); });
    }

    openBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        setDrawer(!body.classList.contains('cn-drawer-open'));
      });
    });

    closeBtns.forEach(function (b) {
      b.addEventListener('click', function () { setDrawer(false); });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.classList.contains('cn-drawer-open')) {
        setDrawer(false);
      }
    });

    if (collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        var collapsed = body.classList.toggle('cn-sidebar-collapsed');
        collapseBtn.setAttribute('aria-expanded', String(!collapsed));
        safeSet(STORAGE_COLLAPSED, collapsed ? '1' : '0');
      });
    }

    // Tree fold/unfold toggles
    document.querySelectorAll('.cn-tree-toggle').forEach(function (toggle) {
      toggle.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var item = toggle.closest('.cn-tree-item');
        if (!item) return;
        var open = item.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    });

    // Ensure active link is visible inside sidebar scroll
    var activeLink = document.querySelector('#cn-sidebar .cn-tree-link.is-active');
    if (activeLink && activeLink.scrollIntoView) {
      try { activeLink.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (e) {}
    }

    // Visited pages tracking
    if (body.getAttribute('data-show-visited') === '1') {
      var visited = {};
      try { visited = JSON.parse(safeGet(STORAGE_VISITED) || '{}') || {}; } catch (e) { visited = {}; }
      var currentUrl = body.getAttribute('data-page-url');
      if (currentUrl) {
        visited[currentUrl] = 1;
        safeSet(STORAGE_VISITED, JSON.stringify(visited));
      }
      document.querySelectorAll('.cn-tree-item[data-nav-url]').forEach(function (item) {
        var u = item.getAttribute('data-nav-url');
        if (u && visited[u]) item.classList.add('is-visited');
      });

      var clearBtn = document.querySelector('[data-clear-history]');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          safeRemove(STORAGE_VISITED);
          document.querySelectorAll('.cn-tree-item.is-visited').forEach(function (item) {
            item.classList.remove('is-visited');
          });
          showToast(body.getAttribute('data-msg-history-cleared') || 'History cleared');
        });
      }
    }
  }

  /* -------------------------------------------------------------------------
     3. Command Palette Search (Bilingual CJK + English)
     ------------------------------------------------------------------------- */
  function initSearch() {
    var modal = document.getElementById('cn-search-modal');
    if (!modal) return;

    var input = document.getElementById('cn-search-input');
    var clearBtn = modal.querySelector('[data-search-clear]');
    var resultsEl = document.getElementById('cn-search-results');
    var quickTags = document.getElementById('cn-search-quick-tags');
    var indexUrl = modal.getAttribute('data-search-index');
    var msgEmpty = modal.getAttribute('data-msg-empty') || '';
    var msgNone = modal.getAttribute('data-msg-none') || '';

    var pages = null;
    var loadingPromise = null;
    var selectedIdx = -1;
    var lastTrigger = null;

    function loadIndex() {
      if (pages) return Promise.resolve(pages);
      if (loadingPromise) return loadingPromise;
      loadingPromise = fetch(indexUrl, { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          pages = Array.isArray(data) ? data.map(function (p) {
            var title = String(p.title || '');
            var tags = Array.isArray(p.tags) ? p.tags : [];
            var section = String(p.section || '');
            var content = String(p.content || '');
            return {
              uri: p.uri,
              title: title,
              tags: tags,
              section: section,
              date: p.date || '',
              content: content,
              _title: title.toLowerCase(),
              _tags: tags.join(' ').toLowerCase(),
              _section: section.toLowerCase(),
              _content: content.toLowerCase()
            };
          }) : [];
          return pages;
        })
        .catch(function () {
          loadingPromise = null;
          return [];
        });
      return loadingPromise;
    }

    function tokenize(q) {
      return String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    }

    function scorePage(p, tokens, fullQuery) {
      var score = 0;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        var matched = false;
        if (p._title.indexOf(t) !== -1) { score += 18; matched = true; }
        if (p._tags.indexOf(t) !== -1) { score += 12; matched = true; }
        if (p._section.indexOf(t) !== -1) { score += 6; matched = true; }
        var ci = p._content.indexOf(t);
        if (ci !== -1) { score += 4; matched = true; }
        if (!matched) return 0;
      }
      if (fullQuery.length > 1) {
        if (p._title.indexOf(fullQuery) !== -1) score += 20;
        if (p._content.indexOf(fullQuery) !== -1) score += 6;
      }
      return score;
    }

    function highlightText(text, tokens) {
      var safe = escapeHtml(text);
      if (!tokens.length) return safe;
      var uniq = tokens.slice().sort(function (a, b) { return b.length - a.length; }).map(escapeRegex);
      var re = new RegExp('(' + uniq.join('|') + ')', 'gi');
      return safe.replace(re, '<mark>$1</mark>');
    }

    function makeSnippet(p, tokens) {
      var content = p.content;
      if (!content) return '';
      var lower = p._content;
      var firstPos = -1;
      for (var i = 0; i < tokens.length; i++) {
        var pos = lower.indexOf(tokens[i]);
        if (pos !== -1 && (firstPos === -1 || pos < firstPos)) firstPos = pos;
      }
      var start = firstPos < 0 ? 0 : Math.max(0, firstPos - 36);
      var end = Math.min(content.length, start + 130);
      var snippet = (start > 0 ? '…' : '') + content.slice(start, end) + (end < content.length ? '…' : '');
      return highlightText(snippet, tokens);
    }

    function updateSelection() {
      var items = resultsEl.querySelectorAll('.cn-search-item');
      items.forEach(function (el, idx) {
        var active = idx === selectedIdx;
        el.classList.toggle('is-selected', active);
        el.setAttribute('aria-selected', String(active));
        if (active && el.scrollIntoView) {
          try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
      });
    }

    function renderResults(query) {
      var q = String(query || '').trim();
      if (clearBtn) clearBtn.hidden = !q;
      if (quickTags) quickTags.hidden = Boolean(q);
      selectedIdx = -1;

      if (!q) {
        resultsEl.innerHTML = '<div class="cn-search-empty">' + escapeHtml(msgEmpty) + '</div>';
        return;
      }

      loadIndex().then(function (list) {
        if (input.value.trim() !== q) return;
        var tokens = tokenize(q);
        var fullQuery = q.toLowerCase();
        var scored = [];
        for (var i = 0; i < list.length; i++) {
          var s = scorePage(list[i], tokens, fullQuery);
          if (s > 0) scored.push({ page: list[i], score: s });
        }
        scored.sort(function (a, b) {
          if (b.score !== a.score) return b.score - a.score;
          return (b.page.date || '').localeCompare(a.page.date || '');
        });
        var top = scored.slice(0, 15);
        if (!top.length) {
          resultsEl.innerHTML = '<div class="cn-search-empty">' + escapeHtml(msgNone) + '</div>';
          return;
        }
        resultsEl.innerHTML = top.map(function (entry) {
          var p = entry.page;
          var sec = p.section ? '<span class="cn-search-item-sec">' + escapeHtml(p.section) + '</span>' : '';
          var snip = makeSnippet(p, tokens);
          return '<a class="cn-search-item" role="option" aria-selected="false" href="' + escapeHtml(p.uri) + '">' +
            '<div class="cn-search-item-head">' +
              '<span class="cn-search-item-title">' + highlightText(p.title, tokens) + '</span>' + sec +
            '</div>' +
            (snip ? '<p class="cn-search-item-snippet">' + snip + '</p>' : '') +
          '</a>';
        }).join('');
        selectedIdx = 0;
        updateSelection();
      });
    }

    function openSearch(trigger) {
      lastTrigger = trigger || document.activeElement;
      modal.hidden = false;
      body.style.overflow = 'hidden';
      loadIndex();
      renderResults(input.value);
      setTimeout(function () { input.focus(); input.select(); }, 10);
    }

    function closeSearch() {
      modal.hidden = true;
      body.style.overflow = '';
      if (lastTrigger && lastTrigger.focus) {
        try { lastTrigger.focus(); } catch (e) {}
      }
    }

    document.querySelectorAll('[data-search-open]').forEach(function (btn) {
      btn.addEventListener('click', function () { openSearch(btn); });
    });

    modal.querySelectorAll('[data-search-close]').forEach(function (btn) {
      btn.addEventListener('click', closeSearch);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        renderResults('');
        input.focus();
      });
    }

    modal.querySelectorAll('[data-search-tag]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        input.value = chip.getAttribute('data-search-tag') || '';
        renderResults(input.value);
        input.focus();
      });
    });

    input.addEventListener('input', function () {
      renderResults(input.value);
    });

    input.addEventListener('keydown', function (e) {
      var items = resultsEl.querySelectorAll('.cn-search-item');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length) {
          selectedIdx = (selectedIdx + 1) % items.length;
          updateSelection();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length) {
          selectedIdx = selectedIdx <= 0 ? items.length - 1 : selectedIdx - 1;
          updateSelection();
        }
      } else if (e.key === 'Enter' && selectedIdx >= 0 && items[selectedIdx]) {
        e.preventDefault();
        window.location.href = items[selectedIdx].getAttribute('href');
      }
    });

    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      var isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.hidden) openSearch(document.activeElement);
        else closeSearch();
      } else if (e.key === '/' && !isEditable && modal.hidden) {
        e.preventDefault();
        openSearch(document.activeElement);
      } else if (e.key === 'Escape' && !modal.hidden) {
        e.preventDefault();
        closeSearch();
      }
    });
  }

  /* -------------------------------------------------------------------------
     4. Reading Progress, Back-to-Top & TOC Scrollspy
     ------------------------------------------------------------------------- */
  function initScrollUI() {
    var progress = document.getElementById('cn-reading-progress');
    var topBtn = document.getElementById('cn-back-to-top');
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll('[data-toc-spy] a[href^="#"]'));
    var headings = [];

    tocLinks.forEach(function (link) {
      var id = decodeURIComponent(link.getAttribute('href').slice(1));
      var target = document.getElementById(id);
      if (target) headings.push({ el: target, link: link });
    });

    var ticking = false;
    function updateScroll() {
      ticking = false;
      var scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      var docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (progress) {
        var pct = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
        progress.style.width = pct.toFixed(1) + '%';
      }
      if (topBtn) {
        topBtn.hidden = scrollTop < 360;
      }
      if (headings.length) {
        var current = headings[0];
        var offset = 110;
        for (var i = 0; i < headings.length; i++) {
          if (headings[i].el.getBoundingClientRect().top <= offset) {
            current = headings[i];
          } else {
            break;
          }
        }
        tocLinks.forEach(function (a) { a.classList.remove('is-active'); });
        if (current && current.link) current.link.classList.add('is-active');
      }
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScroll);
      }
    }, { passive: true });
    updateScroll();

    if (topBtn) {
      topBtn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  /* -------------------------------------------------------------------------
     5. Article Enhancements: Code Blocks, Heading Anchors, Tables, Lightbox
     ------------------------------------------------------------------------- */
  function initCodeBlocks() {
    var labelCopy = body.getAttribute('data-msg-copy') || 'Copy';
    var labelCopied = body.getAttribute('data-msg-copied') || 'Copied';

    var targets = document.querySelectorAll('.cn-prose .highlight, .cn-prose > pre');
    targets.forEach(function (node) {
      if (node.closest('.cn-code-block')) return;
      var pre = node.tagName === 'PRE' ? node : node.querySelector('pre');
      if (!pre) return;
      var code = pre.querySelector('code');
      var lang = '';
      if (code) {
        lang = code.getAttribute('data-lang') || '';
        if (!lang && code.className) {
          var m = code.className.match(/language-([a-z0-9_+#-]+)/i);
          if (m) lang = m[1];
        }
      }
      if (!lang || lang === 'fallback') lang = 'text';

      var wrapper = document.createElement('div');
      wrapper.className = 'cn-code-block';

      var header = document.createElement('div');
      header.className = 'cn-code-header';

      var langEl = document.createElement('span');
      langEl.className = 'cn-code-lang';
      langEl.textContent = lang;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cn-copy-btn';
      btn.textContent = labelCopy;

      btn.addEventListener('click', function () {
        var text = code ? code.textContent : pre.textContent;
        copyText(text, function () {
          btn.textContent = labelCopied;
          btn.classList.add('is-copied');
          setTimeout(function () {
            btn.textContent = labelCopy;
            btn.classList.remove('is-copied');
          }, 1800);
        });
      });

      header.appendChild(langEl);
      header.appendChild(btn);
      node.parentNode.insertBefore(wrapper, node);
      wrapper.appendChild(header);
      wrapper.appendChild(node);
    });
  }

  function initHeadingAnchors() {
    var msgCopied = body.getAttribute('data-msg-link-copied') || 'Link copied';
    document.querySelectorAll('.cn-prose h2[id], .cn-prose h3[id], .cn-prose h4[id]').forEach(function (h) {
      if (h.closest('.cn-event')) return;
      var a = document.createElement('a');
      a.className = 'cn-heading-anchor';
      a.href = '#' + encodeURIComponent(h.id);
      a.textContent = '#';
      a.setAttribute('aria-label', h.textContent);
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var url = window.location.href.split('#')[0] + '#' + h.id;
        window.history.replaceState(null, '', '#' + h.id);
        copyText(url, function () { showToast(msgCopied); });
      });
      h.appendChild(a);
    });
  }

  function initTableWrappers() {
    document.querySelectorAll('.cn-prose table').forEach(function (table) {
      if (table.closest('.cn-table-wrap') || table.classList.contains('lntable')) return;
      var wrap = document.createElement('div');
      wrap.className = 'cn-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function initLightbox() {
    var lb = document.getElementById('cn-lightbox');
    var lbImg = document.getElementById('cn-lightbox-img');
    var lbCap = document.getElementById('cn-lightbox-caption');
    if (!lb || !lbImg) return;

    function close() {
      lb.hidden = true;
      lbImg.removeAttribute('src');
      body.style.overflow = '';
    }

    document.querySelectorAll('.cn-prose img').forEach(function (img) {
      img.classList.add('cn-zoomable');
      img.addEventListener('click', function () {
        lbImg.src = img.currentSrc || img.src;
        lbImg.alt = img.alt || '';
        if (img.alt) {
          lbCap.textContent = img.alt;
          lbCap.hidden = false;
        } else {
          lbCap.hidden = true;
        }
        lb.hidden = false;
        body.style.overflow = 'hidden';
      });
    });

    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target.closest('[data-lightbox-close]')) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !lb.hidden) close();
    });
  }

  /* -------------------------------------------------------------------------
     6. Tabs, Tag Cloud Filter, Interactive Timeline
     ------------------------------------------------------------------------- */
  function initTabs() {
    document.querySelectorAll('.cn-tabs').forEach(function (group) {
      var list = group.querySelector('.cn-tab-list');
      var panels = Array.prototype.slice.call(group.querySelectorAll('.cn-tab-panel'));
      if (!list || !panels.length) return;
      list.innerHTML = '';

      panels.forEach(function (panel, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cn-tab-btn' + (idx === 0 ? ' is-active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(idx === 0));
        btn.textContent = panel.getAttribute('data-tab-name') || ('Tab ' + (idx + 1));
        panel.hidden = idx !== 0;

        btn.addEventListener('click', function () {
          list.querySelectorAll('.cn-tab-btn').forEach(function (b, i) {
            b.classList.toggle('is-active', i === idx);
            b.setAttribute('aria-selected', String(i === idx));
          });
          panels.forEach(function (p, i) { p.hidden = i !== idx; });
        });

        list.appendChild(btn);
      });
    });
  }

  function initTagFilter() {
    var input = document.getElementById('cn-tag-filter');
    var cloud = document.getElementById('cn-tag-cloud');
    var empty = document.getElementById('cn-tag-empty');
    if (!input || !cloud) return;

    var items = Array.prototype.slice.call(cloud.querySelectorAll('.cn-cloud-item'));
    input.addEventListener('input', function () {
      var q = input.value.toLowerCase().trim();
      var visible = 0;
      items.forEach(function (el) {
        var name = el.getAttribute('data-tag-name') || '';
        var show = !q || name.indexOf(q) !== -1;
        el.hidden = !show;
        if (show) visible++;
      });
      if (empty) empty.hidden = visible > 0;
    });
  }

  function initTimelines() {
    document.querySelectorAll('.cn-timeline-wrap').forEach(function (wrap) {
      var listEl = wrap.querySelector('.cn-timeline');
      var events = Array.prototype.slice.call(wrap.querySelectorAll('.cn-event'));
      if (!events.length) return;

      // Sort auto + manual timeline events together strictly by date descending
      if (listEl) {
        events.sort(function (a, b) {
          var da = a.getAttribute('data-date') || '';
          var db = b.getAttribute('data-date') || '';
          return db.localeCompare(da);
        });
        events.forEach(function (ev) { listEl.appendChild(ev); });
      }

      var yearsBox = wrap.querySelector('.cn-timeline-years');
      var searchInput = wrap.querySelector('.cn-timeline-input');
      var toggle = wrap.querySelector('.cn-timeline-toggle');
      var empty = wrap.querySelector('.cn-timeline-empty');

      var labelAll = wrap.getAttribute('data-label-all') || 'All';
      var labelMore = wrap.getAttribute('data-label-more') || 'Show older entries';
      var labelLess = wrap.getAttribute('data-label-less') || 'Hide older entries';
      var limit = 12;

      var activeYear = 'all';
      var expanded = false;

      // Build year chips
      var yearSet = {};
      events.forEach(function (ev) {
        var y = ev.getAttribute('data-year');
        if (y) yearSet[y] = (yearSet[y] || 0) + 1;
      });
      var years = Object.keys(yearSet).sort(function (a, b) { return b.localeCompare(a); });

      if (yearsBox && years.length > 1) {
        function makeChip(value, label) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'cn-year-chip' + (value === activeYear ? ' is-active' : '');
          b.textContent = label;
          b.addEventListener('click', function () {
            activeYear = value;
            yearsBox.querySelectorAll('.cn-year-chip').forEach(function (c) {
              c.classList.toggle('is-active', c === b);
            });
            applyFilter();
          });
          return b;
        }
        yearsBox.appendChild(makeChip('all', labelAll + ' (' + events.length + ')'));
        years.forEach(function (y) {
          yearsBox.appendChild(makeChip(y, y));
        });
      }

      function applyFilter() {
        var q = searchInput ? searchInput.value.toLowerCase().trim() : '';
        var filtered = events.filter(function (ev) {
          var matchYear = activeYear === 'all' || ev.getAttribute('data-year') === activeYear;
          var matchText = !q || (ev.getAttribute('data-search') || '').indexOf(q) !== -1;
          return matchYear && matchText;
        });

        var isUnfiltered = activeYear === 'all' && !q;
        events.forEach(function (ev) { ev.hidden = true; });
        filtered.forEach(function (ev, idx) {
          ev.hidden = isUnfiltered && !expanded && idx >= limit;
        });

        if (empty) empty.hidden = filtered.length > 0;
        if (toggle) {
          if (isUnfiltered && filtered.length > limit) {
            toggle.hidden = false;
            toggle.setAttribute('aria-expanded', String(expanded));
            var hiddenCount = filtered.length - limit;
            toggle.textContent = expanded ? labelLess : (labelMore + ' (' + hiddenCount + ')');
          } else {
            toggle.hidden = true;
          }
        }
      }

      if (searchInput) searchInput.addEventListener('input', applyFilter);
      if (toggle) {
        toggle.addEventListener('click', function () {
          expanded = !expanded;
          applyFilter();
        });
      }

      applyFilter();
    });
  }

  /* -------------------------------------------------------------------------
     7. Lazy Utterances Comments Loader (Synced with Theme)
     ------------------------------------------------------------------------- */
  function initUtterances() {
    var container = document.getElementById('cn-utterances');
    if (!container) return;

    function mount() {
      if (container.getAttribute('data-loaded') === '1') return;
      container.setAttribute('data-loaded', '1');
      var script = document.createElement('script');
      script.src = 'https://utteranc.es/client.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.setAttribute('repo', container.getAttribute('data-repo') || 'CppXL/blog_comment');
      script.setAttribute('issue-term', container.getAttribute('data-issue-term') || 'pathname');
      script.setAttribute('theme', currentTheme() === 'dark' ? 'github-dark' : 'github-light');
      container.appendChild(script);
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          io.disconnect();
          mount();
        }
      }, { rootMargin: '260px' });
      io.observe(container);
    } else {
      mount();
    }
  }

  /* -------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------- */
  function boot() {
    initTheme();
    initSidebar();
    initSearch();
    initCodeBlocks();
    initHeadingAnchors();
    initTableWrappers();
    initLightbox();
    initTabs();
    initTagFilter();
    initTimelines();
    initScrollUI();
    initUtterances();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
