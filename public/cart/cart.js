document.addEventListener('DOMContentLoaded', () => {
    fetch('/api/cart')
        .then(response => response.json())
        .then(data => {
            const container = document.getElementById('cart-container');
            if (data.error) {
                container.innerHTML = `<p>Error: ${data.error}</p>`;
                return;
            }
            
            let html = '<h2>Cart</h2><ul>';
            if (data.data && data.data.length > 0) {
                data.data.forEach(item => {
                    html += `<li>Product ID: ${item.product_id} | Qty: ${item.qty} | Subtotal: ${item.subtotal}</li>`;
                });
            } else {
                html += '<li>Cart is empty</li>';
            }
            html += '</ul>';
            html += `<h3>Total: ${data.total || 0}</h3>`;
            
            container.innerHTML = html;
        })
        .catch(error => {
            console.error('Error fetching cart:', error);
        });
});