'use strict';

// js for the products page
// apiFetch and escapeHtml come from app.js

const message = document.getElementById('message');
const searchInput = document.getElementById('search');
const categoryFilter = document.getElementById('category-filter');
const productGrid = document.getElementById('product-grid');

// category id -> name, so the cards can show the category name
let categoryNames = {};


// ---- helpers ----

function showMessage(text, isError = false) {
    message.textContent = text;
    message.className = isError ? 'msg-error' : 'msg-success';
}

function showLoginMessage() {
    message.innerHTML = 'Please <a href="../auth/login.html">login</a> to add items to your cart.';
    message.className = 'msg-error';
}

function formatPrice(amount) {
    return '$' + Number(amount).toFixed(2);
}


// ---- categories (for the dropdown) ----

async function loadCategories() {
    try {
        const res = await apiFetch('/api/catalog/categories');
        if (!res || !res.ok) return;

        const body = await res.json();

        for (const category of body.data) {
            categoryNames[category.id] = category.name;

            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            categoryFilter.appendChild(option);
        }
    } catch (error) {
        // not a big deal, the page still works without the dropdown
    }
}


// ---- products ----

async function loadProducts() {
    // build the url with the search and category filters
    const params = new URLSearchParams();
    if (searchInput.value.trim() !== '') {
        params.set('q', searchInput.value.trim());
    }
    if (categoryFilter.value !== '') {
        params.set('category_id', categoryFilter.value);
    }

    let url = '/api/catalog/products';
    if (params.toString() !== '') {
        url += '?' + params.toString();
    }

    try {
        const res = await apiFetch(url);
        if (!res) return;

        if (!res.ok) {
            showMessage('Could not load products.', true);
            return;
        }

        const body = await res.json();

        if (body.data.length === 0) {
            productGrid.innerHTML = '<p class="empty-state">No products found.</p>';
            return;
        }

        let cards = '';
        for (const product of body.data) {
            const inStock = product.stock > 0;
            const category = categoryNames[product.category_id] || '';

            cards += `
                <div class="product-card">
                    <span class="category">${escapeHtml(category)}</span>
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="id">Product #${product.id}</p>
                    <p class="price">${formatPrice(product.price)}</p>
                    <p class="stock ${inStock ? '' : 'out'}">
                        ${inStock ? product.stock + ' in stock' : 'Out of stock'}
                    </p>
                    <button class="btn add-btn" data-id="${product.id}" ${inStock ? '' : 'disabled'}>
                        Add to Cart
                    </button>
                </div>`;
        }

        productGrid.innerHTML = cards;
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
}


// ---- add to cart (talks to the cart module) ----
// the cards are made after the page loads, so i listen on the grid instead

productGrid.addEventListener('click', async function (event) {
    if (!event.target.classList.contains('add-btn')) return;

    const button = event.target;
    button.disabled = true;

    try {
        const res = await apiFetch('/api/cart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ product_id: Number(button.dataset.id), qty: 1 })
        });

        // null means the cart module is down (apiFetch shows the banner)
        if (res) {
            if (res.status === 201) {
                message.innerHTML = 'Added to your cart! <a href="../cart/cart.html">View cart</a>';
                message.className = 'msg-success';
            } else if (res.status === 401) {
                showLoginMessage();
            } else {
                showMessage('Could not add this product.', true);
            }
        }
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }

    button.disabled = false;
});


// ---- filters ----

// wait a bit after typing so we dont send a request on every key
let searchTimer = null;
searchInput.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadProducts, 300);
});

categoryFilter.addEventListener('change', loadProducts);


// load categories first so the cards can show category names
loadCategories().then(loadProducts);
