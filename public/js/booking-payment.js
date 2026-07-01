const payNowBtn = document.querySelector("#payNowBtn");
const paymentStatusNote = document.querySelector("#paymentStatusNote");

function setStatus(message) {
  if (paymentStatusNote) {
    paymentStatusNote.textContent = message;
  }
}

async function createPaymentOrder(bookingId) {
  const response = await fetch(`/bookings/${bookingId}/payment/order`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.message || "Unable to create payment order");
  }

  return payload;
}

async function verifyPayment(bookingId, payment) {
  const response = await fetch(`/bookings/${bookingId}/payment/verify`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ payment }),
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.message || "Payment verification failed");
  }

  return payload;
}

function openRazorpayCheckout(order, bookingMeta) {
  const options = {
    key: order.keyId,
    amount: order.amount,
    currency: order.currency,
    name: "StayFinder",
    description: bookingMeta.title,
    order_id: order.orderId,
    prefill: {
      name: bookingMeta.name,
      email: bookingMeta.email,
    },
    theme: {
      color: "#111827",
    },
    handler: async (response) => {
      setStatus("Verifying payment...");
      await verifyPayment(order.bookingId, {
        orderId: response.razorpay_order_id,
        paymentId: response.razorpay_payment_id,
        signature: response.razorpay_signature,
      });
      window.location.reload();
    },
    modal: {
      ondismiss: () => setStatus("Payment window closed. You can try again."),
    },
  };

  const checkout = new window.Razorpay(options);
  checkout.open();
}

if (payNowBtn) {
  payNowBtn.addEventListener("click", async () => {
    try {
      payNowBtn.disabled = true;
      setStatus("Preparing secure checkout...");

      const bookingId = payNowBtn.dataset.bookingId;
      const order = await createPaymentOrder(bookingId);

      if (order.alreadyPaid) {
        window.location.reload();
        return;
      }

      openRazorpayCheckout(order, {
        title: payNowBtn.dataset.bookingTitle || "Stay booking",
        name: payNowBtn.dataset.bookingName || "Guest",
        email: payNowBtn.dataset.bookingEmail || "",
      });
    } catch (error) {
      setStatus(error.message || "Payment could not be started.");
    } finally {
      payNowBtn.disabled = false;
    }
  });
}