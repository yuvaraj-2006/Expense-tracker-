// ===== EXPENSE TRACKER APP =====

(function () {
    'use strict';

    // ===== CONFIGURATION =====
    const STORAGE_KEY = 'expense_tracker_data';
    const THEME_KEY = 'expense_tracker_theme';

    const CATEGORIES = {
        expense: [
            { name: 'Food & Dining', emoji: '🍽️' },
            { name: 'Transport', emoji: '🚗' },
            { name: 'Shopping', emoji: '🛒' },
            { name: 'Housing', emoji: '🏠' },
            { name: 'Utilities', emoji: '⚡' },
            { name: 'Healthcare', emoji: '🏥' },
            { name: 'Entertainment', emoji: '🎬' },
            { name: 'Education', emoji: '📚' },
            { name: 'Personal Care', emoji: '💇' },
            { name: 'Other', emoji: '📦' }
        ],
        income: [
            { name: 'Salary', emoji: '💰' },
            { name: 'Freelance', emoji: '💻' },
            { name: 'Investment', emoji: '📈' },
            { name: 'Gift', emoji: '🎁' },
            { name: 'Other', emoji: '💵' }
        ]
    };

    const CHART_COLORS = [
        '#6366f1', '#f59e0b', '#10b981', '#ef4444',
        '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'
    ];
    const CHART_COLORS_DARK = [
        '#818cf8', '#fbbf24', '#34d399', '#f87171',
        '#a78bfa', '#f472b6', '#2dd4bf', '#fb923c'
    ];

    // ===== STATE =====
    let transactions = [];
    let deleteTargetId = null;

    // ===== DOM ELEMENTS =====
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const els = {
        themeToggle: $('#theme-toggle'),
        form: $('#transaction-form'),
        descInput: $('#tx-description'),
        amountInput: $('#tx-amount'),
        typeSelect: $('#tx-type'),
        categorySelect: $('#tx-category'),
        dateInput: $('#tx-date'),
        totalIncome: $('#total-income'),
        totalExpense: $('#total-expense'),
        netBalance: $('#net-balance'),
        transactionsList: $('#transactions-list'),
        transactionsEmpty: $('#transactions-empty'),
        filterType: $('#filter-type'),
        filterCategory: $('#filter-category'),
        chartCanvas: $('#expense-chart'),
        chartEmpty: $('#chart-empty'),
        chartLegend: $('#chart-legend'),
        deleteModal: $('#delete-modal'),
        btnCancel: $('#btn-cancel-delete'),
        btnConfirm: $('#btn-confirm-delete'),
    };

    // ===== THEME MANAGEMENT =====
    function initTheme() {
        const saved = localStorage.getItem(THEME_KEY);
        if (saved) {
            document.documentElement.setAttribute('data-theme', saved);
        }
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem(THEME_KEY, next);
        drawChart(); // redraw chart with proper colors
    }

    function isDark() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    // ===== DATA PERSISTENCE =====
    function loadData() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            transactions = raw ? JSON.parse(raw) : [];
        } catch {
            transactions = [];
        }
    }

    function saveData() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    }

    // ===== CATEGORY POPULATION =====
    function populateCategories() {
        const type = els.typeSelect.value;
        const cats = CATEGORIES[type] || CATEGORIES.expense;
        els.categorySelect.innerHTML = '<option value="" disabled selected>Select category</option>';
        cats.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat.name;
            opt.textContent = `${cat.emoji}  ${cat.name}`;
            els.categorySelect.appendChild(opt);
        });

        // Also update filter categories
        populateFilterCategories();
    }

    function populateFilterCategories() {
        const currentFilter = els.filterCategory.value;
        const allCats = new Set();
        transactions.forEach(t => allCats.add(t.category));

        els.filterCategory.innerHTML = '<option value="all">All Categories</option>';
        [...allCats].sort().forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            els.filterCategory.appendChild(opt);
        });

        // Restore selection if possible
        if ([...els.filterCategory.options].some(o => o.value === currentFilter)) {
            els.filterCategory.value = currentFilter;
        }
    }

    // ===== FORM HANDLING =====
    function handleSubmit(e) {
        e.preventDefault();

        const tx = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            description: els.descInput.value.trim(),
            amount: parseFloat(els.amountInput.value),
            type: els.typeSelect.value,
            category: els.categorySelect.value,
            date: els.dateInput.value,
            createdAt: Date.now()
        };

        if (!tx.description || !tx.amount || !tx.category || !tx.date) return;

        transactions.unshift(tx);
        saveData();
        els.form.reset();
        els.dateInput.value = todayString();
        populateCategories();
        renderAll();
    }

    // ===== RENDERING =====
    function renderAll() {
        renderSummary();
        renderTransactions();
        drawChart();
        populateFilterCategories();
    }

    function renderSummary() {
        let income = 0, expense = 0;
        transactions.forEach(t => {
            if (t.type === 'income') income += t.amount;
            else expense += t.amount;
        });

        els.totalIncome.textContent = formatCurrency(income);
        els.totalExpense.textContent = formatCurrency(expense);
        els.netBalance.textContent = formatCurrency(income - expense);
    }

    function renderTransactions() {
        const filterType = els.filterType.value;
        const filterCat = els.filterCategory.value;

        let filtered = transactions.filter(t => {
            if (filterType !== 'all' && t.type !== filterType) return false;
            if (filterCat !== 'all' && t.category !== filterCat) return false;
            return true;
        });

        if (filtered.length === 0) {
            els.transactionsEmpty.classList.remove('hidden');
            // Remove old items
            els.transactionsList.querySelectorAll('.transaction-item').forEach(el => el.remove());
            return;
        }

        els.transactionsEmpty.classList.add('hidden');

        // Build HTML
        let html = '';
        filtered.forEach((t, i) => {
            const catInfo = getCategoryInfo(t.type, t.category);
            const sign = t.type === 'income' ? '+' : '-';
            html += `
                <div class="transaction-item" style="animation-delay:${i * 0.04}s" data-id="${t.id}">
                    <div class="tx-icon ${t.type}">${catInfo.emoji}</div>
                    <div class="tx-details">
                        <div class="tx-description">${escapeHtml(t.description)}</div>
                        <div class="tx-meta">
                            <span class="tx-category-badge">${escapeHtml(t.category)}</span>
                            <span class="tx-date">${formatDate(t.date)}</span>
                        </div>
                    </div>
                    <div class="tx-amount ${t.type}">${sign}${formatCurrency(t.amount)}</div>
                    <button class="tx-delete" data-id="${t.id}" title="Delete transaction">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                            <path d="M10 11v6"/>
                            <path d="M14 11v6"/>
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                        </svg>
                    </button>
                </div>
            `;
        });

        // Replace only transaction items, keep empty state node
        els.transactionsList.querySelectorAll('.transaction-item').forEach(el => el.remove());
        els.transactionsEmpty.insertAdjacentHTML('beforebegin', html);
    }

    // ===== CHART (Pure Canvas) =====
    function drawChart() {
        const ctx = els.chartCanvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = els.chartCanvas.parentElement.getBoundingClientRect();
        const size = Math.min(rect.width, rect.height);

        els.chartCanvas.width = size * dpr;
        els.chartCanvas.height = size * dpr;
        els.chartCanvas.style.width = size + 'px';
        els.chartCanvas.style.height = size + 'px';
        ctx.scale(dpr, dpr);

        // Aggregate expense categories
        const catTotals = {};
        transactions.forEach(t => {
            if (t.type !== 'expense') return;
            catTotals[t.category] = (catTotals[t.category] || 0) + t.amount;
        });

        const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((s, e) => s + e[1], 0);

        if (entries.length === 0 || total === 0) {
            els.chartEmpty.classList.remove('hidden');
            els.chartCanvas.classList.add('hidden');
            els.chartLegend.innerHTML = '';
            return;
        }

        els.chartEmpty.classList.add('hidden');
        els.chartCanvas.classList.remove('hidden');

        const colors = isDark() ? CHART_COLORS_DARK : CHART_COLORS;
        const cx = size / 2;
        const cy = size / 2;
        const outerR = size / 2 - 8;
        const innerR = outerR * 0.58; // Donut hole

        let startAngle = -Math.PI / 2;

        entries.forEach(([, value], i) => {
            const sliceAngle = (value / total) * 2 * Math.PI;
            const endAngle = startAngle + sliceAngle;
            const color = colors[i % colors.length];

            ctx.beginPath();
            ctx.moveTo(cx + innerR * Math.cos(startAngle), cy + innerR * Math.sin(startAngle));
            ctx.arc(cx, cy, outerR, startAngle, endAngle);
            ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();

            startAngle = endAngle;
        });

        // Center text
        ctx.fillStyle = isDark() ? '#eaedf3' : '#1a1d26';
        ctx.font = `700 ${size * 0.085}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatCurrency(total), cx, cy + 4);

        ctx.fillStyle = isDark() ? '#6b7194' : '#8e93a6';
        ctx.font = `500 ${size * 0.048}px Inter, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText('Total Spent', cx, cy + 8);

        // Legend
        let legendHtml = '';
        entries.forEach(([cat, value], i) => {
            const pct = ((value / total) * 100).toFixed(1);
            legendHtml += `
                <div class="legend-item">
                    <span class="legend-dot" style="background:${colors[i % colors.length]}"></span>
                    ${escapeHtml(cat)} (${pct}%)
                </div>
            `;
        });
        els.chartLegend.innerHTML = legendHtml;
    }

    // ===== DELETE FLOW =====
    function showDeleteModal(id) {
        deleteTargetId = id;
        els.deleteModal.classList.add('active');
    }

    function hideDeleteModal() {
        deleteTargetId = null;
        els.deleteModal.classList.remove('active');
    }

    function confirmDelete() {
        if (!deleteTargetId) return;
        transactions = transactions.filter(t => t.id !== deleteTargetId);
        saveData();
        hideDeleteModal();
        renderAll();
    }

    // ===== UTILITIES =====
    function formatCurrency(n) {
        return '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatDate(dateStr) {
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function todayString() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function getCategoryInfo(type, name) {
        const list = CATEGORIES[type] || CATEGORIES.expense;
        return list.find(c => c.name === name) || { name, emoji: '📋' };
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ===== EVENT LISTENERS =====
    function init() {
        initTheme();
        loadData();

        // Set today as default date
        els.dateInput.value = todayString();

        // Populate categories
        populateCategories();

        // Theme toggle
        els.themeToggle.addEventListener('click', toggleTheme);

        // Form
        els.form.addEventListener('submit', handleSubmit);
        els.typeSelect.addEventListener('change', populateCategories);

        // Filters
        els.filterType.addEventListener('change', renderTransactions);
        els.filterCategory.addEventListener('change', renderTransactions);

        // Delete buttons (delegated)
        els.transactionsList.addEventListener('click', (e) => {
            const btn = e.target.closest('.tx-delete');
            if (btn) {
                showDeleteModal(btn.dataset.id);
            }
        });

        // Modal
        els.btnCancel.addEventListener('click', hideDeleteModal);
        els.btnConfirm.addEventListener('click', confirmDelete);
        els.deleteModal.addEventListener('click', (e) => {
            if (e.target === els.deleteModal) hideDeleteModal();
        });

        // Resize chart
        window.addEventListener('resize', debounce(drawChart, 200));

        // Initial render
        renderAll();
    }

    function debounce(fn, ms) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    }

    // ===== BOOT =====
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
