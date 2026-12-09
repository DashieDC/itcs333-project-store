'use strict';

// m4 orders frontend - used by checkout.html, orders.html and order.html
// uses apiFetch() and escapeHtml() from ../app.js

const message = document.getElementById('message');
const placeOrderButton = document.getElementById('place-order-button');
const orderResult = document.getElementById('order-result');
const ordersList = document.getElementById('orders-list');
const orderDetails = document.getElementById('order-details');


// ---------- helpers ----------

function showMessage(text, isError = false) {
    if (!message) return;

    message.textContent = text;
    message.style.color = isError ? 'red' : 'green';
}

function showLoginMessage() {
    message.innerHTML = 'Please <a href="../auth/login.html">login</a> first.';
    message.style.color = 'red';
}

function formatPrice(amount) {
    return '$' + Number(amount).toFixed(2);
}

function formatDate(value) {
    const date = new Date(value);
    return isNaN(date) ? value : date.toLocaleString();
}

// builds the items table for one order
function itemsTable(items) {
    let rows = '';
    for (const item of items) {
        rows += `
            <tr>
                <td>#${item.product_id}</td>
                <td>${item.qty}</td>
                <td>${formatPrice(item.unit_price)}</td>
                <td>${formatPrice(item.unit_price * item.qty)}</td>
            </tr>`;
    }

    return `
        <table>
            <tr><th>Product</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr>
            ${rows}
        </table>`;
}

// shows a full order (used after checkout and on the details page)
function orderHtml(order) {
    return `
        <p><strong>Order #${order.id}</strong></p>
        <p>Date: ${escapeHtml(formatDate(order.created_at))}</p>
        ${itemsTable(order.items)}
        <p class="total">Total: ${formatPrice(order.total)}</p>`;
}


// ---------- checkout page ----------

if (placeOrderButton) {
    placeOrderButton.addEventListener('click', async function () {
        placeOrderButton.disabled = true;

        try {
            const res = await apiFetch('/api/orders', {
                method: 'POST',
                credentials: 'same-origin'
            });

            // apiFetch already showed the banner if a service is down
            if (!res) {
                placeOrderButton.disabled = false;
                return;
            }

            const data = await res.json();

            if (res.status === 201) {
                showMessage('Your order has been placed!');
                orderResult.innerHTML = orderHtml(data) +
                    `<p><a href="order.html?id=${data.id}">View order</a></p>`;
                placeOrderButton.hidden = true;
                return;
            }

            if (data.error === 'AUTH_REQUIRED') {
                showLoginMessage();
            } else if (data.error === 'CART_EMPTY') {
                showMessage('Your cart is empty.', true);
            } else if (data.error === 'INSUFFICIENT_STOCK') {
                showMessage('Not enough stock for product #' + data.product_id + '.', true);
            } else {
                showMessage('Could not place the order.', true);
            }
        } catch (error) {
            showMessage('Something went wrong, please try again.', true);
        }

        placeOrderButton.disabled = false;
    });
}


// ---------- order history page ----------

async function loadOrders() {
    try {
        const res = await apiFetch('/api/orders', { credentials: 'same-origin' });
        if (!res) return;

        const data = await res.json();

        if (res.status === 401) {
            showLoginMessage();
            return;
        }
        if (!res.ok) {
            showMessage('Could not load your orders.', true);
            return;
        }

        if (data.data.length === 0) {
            ordersList.innerHTML = '<p>You have no orders yet.</p>';
            return;
        }

        let rows = '';
        for (const order of data.data) {
            rows += `
                <tr>
                    <td><a href="order.html?id=${order.id}">#${order.id}</a></td>
                    <td>${escapeHtml(formatDate(order.created_at))}</td>
                    <td>${formatPrice(order.total)}</td>
                </tr>`;
        }

        ordersList.innerHTML = `
            <table>
                <tr><th>Order</th><th>Date</th><th>Total</th></tr>
                ${rows}
            </table>`;
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
}

if (ordersList) {
    loadOrders();
}


// ---------- order details page ----------

async function loadOrderDetails() {
    // the id comes from the url, e.g. order.html?id=10
    const id = new URLSearchParams(window.location.search).get('id');

    if (!id) {
        showMessage('No order selected.', true);
        return;
    }

    try {
        const res = await apiFetch('/api/orders/' + encodeURIComponent(id), { credentials: 'same-origin' });
        if (!res) return;

        const data = await res.json();

        if (res.ok) {
            orderDetails.innerHTML = orderHtml(data);
        } else if (data.error === 'AUTH_REQUIRED') {
            showLoginMessage();
        } else if (data.error === 'FORBIDDEN') {
            showMessage('You are not allowed to view this order.', true);
        } else if (data.error === 'NOT_FOUND') {
            showMessage('Order not found.', true);
        } else {
            showMessage('Could not load the order.', true);
        }
    } catch (error) {
        showMessage('Something went wrong, please try again.', true);
    }
}

if (orderDetails) {
    loadOrderDetails();
}
