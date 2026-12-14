'use strict';
const message = document.getElementById('message');
const form = document.getElementById('product-form');
const productIdInput = document.getElementById('product-id');
const nameInput = document.getElementById('name');
const priceInput = document.getElementById('price');
const stockInput = document.getElementById('stock');
const categorySelect = document.getElementById('category');
const formTitle = document.getElementById('form-title');
const saveButton = document.getElementById('save-button');
const cancelButton = document.getElementById('cancel-button');
const productsBody = document.getElementById('products-body');
const salesBody = document.getElementById('sales-body');
const revenueText = document.getElementById('revenue');

let products = [];

function showMessage(text, isError) {
    message.textContent = text;
    message.style.color = isError ? '#c0392b' : 'green';
}

async function loadCategories() {
    const res = await apiFetch('/api/catalog/categories');
    if (!res) return;
    const body = await res.json();
    let options = '';
    for (const cat of body.data) {
        options += `<option value="${cat.id}">${escapeHtml(cat.name)}</option>`;
    }
    categorySelect.innerHTML = options;
}

async function loadAdminProducts() {
    const res = await apiFetch('/api/catalog/products');
    if (!res) return;
    const body = await res.json();
    products = body.data;
    let rows = '';
    for (const p of products) {
        rows += `
            <tr>
                <td>${p.id}</td>
                <td>${escapeHtml(p.name)}</td>
                <td>$${Number(p.price).toFixed(2)}</td>
                <td>${p.stock}</td>
                <td>
                    <button class="btn btn-small" onclick="editProduct(${p.id})">Edit</button>
                    <button class="btn btn-small btn-red" onclick="deleteProduct(${p.id})">Delete</button>
                </td>
            </tr>`;
    }
    productsBody.innerHTML = rows;
}

function editProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;
    productIdInput.value = product.id;
    nameInput.value = product.name;
    priceInput.value = product.price;
    stockInput.value = product.stock;
    categorySelect.value = product.category_id;
    formTitle.textContent = 'Edit Product #' + product.id;
    saveButton.textContent = 'Save';
}

function resetForm() {
    form.reset();
    productIdInput.value = '';
    formTitle.textContent = 'Add Product';
    saveButton.textContent = 'Add';
}

form.addEventListener('submit', async function (e) {
    e.preventDefault();
    const id = productIdInput.value;
    const data = {
        category_id: Number(categorySelect.value),
        name: nameInput.value,
        price: priceInput.value === '' ? null : Number(priceInput.value),
        stock: stockInput.value === '' ? 0 : Number(stockInput.value),
    };
    const url = id ? '/api/admin/products/' + id : '/api/admin/products';
    const method = id ? 'PUT' : 'POST';
    const res = await apiFetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res) return;
    const body = await res.json();
    if (res.status === 201 || res.status === 200) {
        showMessage(id ? 'Product updated.' : 'Product added.', false);
        resetForm();
        loadAdminProducts();
    } else if (res.status === 422) {
        showMessage('Please check: ' + Object.keys(body.fields).join(', '), true);
    } else if (res.status === 401 || res.status === 403) {
        showMessage('You must be logged in as admin.', true);
    } else {
        showMessage('Something went wrong.', true);
    }
});

cancelButton.addEventListener('click', resetForm);

async function deleteProduct(id) {
    if (!confirm('Delete product #' + id + '?')) return;
    const res = await apiFetch('/api/admin/products/' + id, { method: 'DELETE' });
    if (!res) return;
    if (res.status === 200) {
        showMessage('Product deleted.', false);
        loadAdminProducts();
    } else if (res.status === 404) {
        showMessage('Product not found.', true);
    } else if (res.status === 409) {
        showMessage('This product is in an order or a cart, so it cannot be deleted.', true);
    } else if (res.status === 401 || res.status === 403) {
        showMessage('You must be logged in as admin.', true);
    } else {
        showMessage('Something went wrong.', true);
    }
} 

async function loadReport() {
    const res = await apiFetch('/api/admin/reports/sales');
    if (!res) return;
    if (res.status === 401 || res.status === 403) {
        salesBody.innerHTML = '<tr><td colspan="4">Login as admin to see the report.</td></tr>';
        return;
    }
    const body = await res.json();
    let rows = '';
    for (const order of body.data) {
        rows += `
            <tr>
                <td>#${order.order_id}</td>
                <td>${order.user_id}</td>
                <td>$${Number(order.total).toFixed(2)}</td>
                <td>${escapeHtml(new Date(order.created_at).toLocaleString())}</td>
            </tr>`;
    }
    if (body.data.length === 0) {
        rows = '<tr><td colspan="4">No orders yet.</td></tr>';
    }
    salesBody.innerHTML = rows;
    revenueText.textContent = '$' + Number(body.revenue).toFixed(2);
}

loadCategories();
loadAdminProducts();
loadReport();