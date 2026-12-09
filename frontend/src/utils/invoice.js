function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildInvoiceHtml(order) {
  const items = order.items || order.orderItems || [];
  const rows = items.map((item) => {
    const qty = Number(item.quantity || 1);
    const price = Number(item.price || 0);
    return `<tr>
      <td>${escapeHtml(item.name || item.title || "Product")}${item.size ? ` (${escapeHtml(item.size)})` : ""}</td>
      <td>${qty}</td>
      <td>${money(price)}</td>
      <td>${money(price * qty)}</td>
    </tr>`;
  }).join("");

  const orderId = order.orderId || order._id || "";
  const total = order.total ?? order.orderTotal ?? 0;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ShopHub Invoice ${escapeHtml(orderId)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 32px; }
    h1 { margin: 0 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; }
    th, td { border-bottom: 1px solid #ddd; text-align: left; padding: 8px; }
    .total { font-size: 18px; font-weight: bold; text-align: right; margin-top: 16px; }
    .muted { color: #555; }
    footer { margin-top: 40px; border-top: 1px solid #ddd; padding-top: 12px; color: #555; font-size: 12px; }
  </style>
</head>
<body>
  <h1>ShopHub</h1>
  <p class="muted">Tax invoice / order receipt</p>
  <p><strong>Order ID:</strong> ${escapeHtml(orderId)}</p>
  <p><strong>Date:</strong> ${escapeHtml(order.createdAt ? new Date(order.createdAt).toLocaleString() : new Date().toLocaleString())}</p>
  <p><strong>Customer:</strong> ${escapeHtml(order.customerName || "")}</p>
  <p><strong>Email:</strong> ${escapeHtml(order.email || "")}</p>
  <p><strong>Phone:</strong> ${escapeHtml(order.phone || "")}</p>
  <p><strong>Ship to:</strong> ${escapeHtml([order.address, order.city, order.zip].filter(Boolean).join(", "))}</p>
  <p><strong>Payment:</strong> ${escapeHtml(order.payment?.status || order.paymentMethod || "recorded")} · <strong>Status:</strong> ${escapeHtml(order.status || "order_received")}</p>
  <table>
    <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
    <tbody>${rows || "<tr><td colspan='4'>No items</td></tr>"}</tbody>
  </table>
  <p class="total">Total ${money(total)}</p>
  <footer>ShopHub · This invoice was generated from your saved order. Thank you for shopping with us.</footer>
</body>
</html>`;
}

export function downloadInvoice(order) {
  const html = buildInvoiceHtml(order);
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const id = order.orderId || order._id || "order";
  link.href = url;
  link.download = `shophub-invoice-${id}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
