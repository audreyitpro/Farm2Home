// Shared by Expo and both Stripe checkout routes. Input and output are USD.
const CUSTOMER_FEE_PERCENT = 6;

function customerFee(subtotal) {
  const cents = Math.round(subtotal * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return 0;
  return Math.round(cents * CUSTOMER_FEE_PERCENT / 100) / 100;
}

module.exports = { CUSTOMER_FEE_PERCENT, customerFee };
