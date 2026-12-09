'use strict';

// js for my orders pages (checkout, my orders, order details)
// apiFetch and escapeHtml come from app.js

const message = document.getElementById('message');
const placeOrderButton = document.getElementById('place-order-button');
const checkoutCard = document.getElementById('checkout-card');
const orderResult = document.getElementById('order-result');
const ordersList = document.getElementById('orders-list');
const orderDetails = document.getElementById('order-details');


// .....HELPERS.....

function showMessage(text, isError = false) {
    if (!message) return;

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

function formatDate(value) {
    const date = new Date(value);
    return isNaN(date) ? value : date.toLocaleString();
}

// table of the items in an order
function itemsTable(items) {
    let rows = '';
    for (const item of items) {
        rows += `
            <tr>
                <td>Product #${item.product_id}</td>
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

// the whole order card, i use it after checkout and on the details page
function orderHtml(order) {
    return `
        <div class="card">
            <div class="order-info">
                <strong>Order #${order.id}</strong>
                <span>${escapeHtml(formatDate(order.created_at))}</span>
            </div>
            ${itemsTable(order.items)}
            <p class="total">Total: ${formatPrice(order.total)}</p>
        </div>`;
}


// ...CHECKOUT....

if (placeOrderButton) {
    placeOrderButton.addEventListener('click', async function () {
        // disable so they cant click twice and order twice
        placeOrderButton.disabled = true;

        try {
            const res = await apiFetch('/api/orders', {
                method: 'POST',
                credentials: 'same-origin'
            });

            // null means a service is down (apiFetch shows the banner)
            if (!res) {
                placeOrderButton.disabled = false;
                return;
            }

            const data = await res.json();

            if (res.status === 201) {
                showMessage('Your order has been placed!');
                checkoutCard.hidden = true;
                orderResult.innerHTML = orderHtml(data) +
                    `<a href="order.html?id=${data.id}" class="btn">View Order</a>`;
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


// ...MY ORDERS...

async function loadOrders() {
    ordersList.innerHTML = '<p class="empty-state">Loading...</p>';

    try {
        const res = await apiFetch('/api/orders', { credentials: 'same-origin' });
        if (!res) {
            ordersList.hidden = true;
            return;
        }

        const data = await res.json();

        if (res.status === 401) {
            ordersList.hidden = true;
            showLoginMessage();
            return;
        }
        if (!res.ok) {
            ordersList.hidden = true;
            showMessage('Could not load your orders.', true);
            return;
        }

        if (data.data.length === 0) {
            ordersList.innerHTML = '<p class="empty-state">You have no orders yet.</p>';
            return;
        }

        let rows = '';
        for (const order of data.data) {
            rows += `
                <tr>
                    <td><strong>#${order.id}</strong></td>
                    <td>${escapeHtml(formatDate(order.created_at))}</td>
                    <td>${formatPrice(order.total)}</td>
                    <td><a href="order.html?id=${order.id}" class="btn btn-small">View</a></td>
                </tr>`;
        }

        ordersList.innerHTML = `
            <table>
                <tr><th>Order</th><th>Date</th><th>Total</th><th></th></tr>
                ${rows}
            </table>`;
    } catch (error) {
        ordersList.hidden = true;
        showMessage('Something went wrong, please try again.', true);
    }
}

if (ordersList) {
    loadOrders();
}


// ...ORDER DETAILS...

async function loadOrderDetails() {
    // get the id from the link (order.html?id=5)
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
