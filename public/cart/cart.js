'use strict';

// js for the cart page
// apiFetch and escapeHtml come from app.js

const message = document.getElementById('message');
const addForm = document.getElementById('add-form');
const cartContainer = document.getElementById('cart-container');


// ---- helpers ----

function showMessage(text, isError = false) {
    message.textContent = text;
    message.className = isError ? 'msg-error' : 'msg-success';
}

function showLoginMessage() {
    message.innerHTML = 'Please <a href="../auth/login.html">login</a> first.';
    message.className = 'msg-error';
}

function formatPrice(amount) {
    return '$' + Number(amount).toFixed(2);
}

// small wrapper so every request sends json and the login cookie
async function cartRequest(url, method, data = null) {
    const options = {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin'
    };
    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const res = await apiFetch(url, options);
    if (!res) return null; // service down, apiFetch shows the banner

    const body = await res.json();
    return { status: res.status, ok: res.ok, data: body };
}


// ---- show the cart ----

async function loadCart() {
    try {
        const result = await cartRequest('/api/cart', 'GET');
        if (!result) {
            cartContainer.hidden = true;
            return;
        }

        if (result.status === 401) {
            cartContainer.hidden = true;
            addForm.closest('.card').hidden = true;
            showLoginMessage();
            return;
        }
        if (!result.ok) {
            showMessage('Could not load your cart.', true);
            return;
        }

        const items = result.data.data;

        if (items.length === 0) {
            cartContainer.innerHTML = '<p class="empty-state">Your cart is empty.</p>';
            return;
        }

        let rows = '';
        for (const item of items) {
            rows += `
                <tr>
                    <td>Product #${item.product_id}</td>
                    <td>${formatPrice(item.unit_price)}</td>
                    <td>
                        <input type="number" class="qty-input" min="1"
                               value="${item.qty}" data-id="${item.id}">
                    </td>
                    <td>${formatPrice(item.subtotal)}</td>
                    <td>
                        <button class="btn btn-small btn-danger remove-btn" data-id="${item.id}">Remove</button>
                    </td>
                </tr>`;
        }

        cartContainer.innerHTML = `
            <table>
                <tr><th>Product</th><th>Price</th><th>Qty</th><th>Subtotal</th><th></th></tr>
                ${rows}
            </table>
            <div class="cart-footer">
                <span class="total">Total: ${formatPrice(result.data.total)}</span>
                <a href="../orders/checkout.html" class="btn">Go to Checkout</a>
            </div>`;
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
}


// ---- add to cart ----

addForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    const productId = Number(document.getElementById('product-id').value);
    const qty = Number(document.getElementById('add-qty').value);

    try {
        const result = await cartRequest('/api/cart', 'POST', { product_id: productId, qty: qty });
        if (!result) return;

        if (result.status === 201) {
            showMessage('Added to your cart!');
            addForm.reset();
            loadCart();
        } else if (result.data.error === 'AUTH_REQUIRED') {
            showLoginMessage();
        } else if (result.data.error === 'PRODUCT_NOT_FOUND') {
            showMessage('That product does not exist.', true);
        } else if (result.data.error === 'VALIDATION') {
            showMessage('Quantity must be at least 1.', true);
        } else {
            showMessage('Could not add the product.', true);
        }
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
});


// ---- change qty / remove ----
// the rows are made after the page loads, so i listen on the container instead

cartContainer.addEventListener('change', async function (event) {
    if (!event.target.classList.contains('qty-input')) return;

    const id = event.target.dataset.id;
    const qty = Number(event.target.value);

    if (qty < 1) {
        showMessage('Quantity must be at least 1.', true);
        loadCart();
        return;
    }

    try {
        const result = await cartRequest('/api/cart/' + id, 'PATCH', { qty: qty });
        if (!result) return;

        if (result.ok) {
            showMessage('Quantity updated.');
        } else {
            showMessage('Could not update the quantity.', true);
        }
        loadCart();
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
});

cartContainer.addEventListener('click', async function (event) {
    if (!event.target.classList.contains('remove-btn')) return;

    const id = event.target.dataset.id;

    try {
        const result = await cartRequest('/api/cart/' + id, 'DELETE');
        if (!result) return;

        if (result.ok) {
            showMessage('Item removed.');
        } else {
            showMessage('Could not remove the item.', true);
        }
        loadCart();
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
});


loadCart();
