(function () {
  if (window.location.hostname === 'shop.netwrxsolutions.com') {
    window.location.replace(
      'https://www.netwrxsolutions.com' +
        window.location.pathname +
        window.location.search +
        window.location.hash
    );
  }
})();

/** Deployed Google Apps Script web app (ends with /exec). */
window.TENDER_SIGNUP = {
  webAppUrl: 'https://script.google.com/macros/s/AKfycbxmMsLs0NCZgv72awtPzfGeXflVthlidx4RFjYxVQVUD0W41jZcur55AOPc_m53G4YU5Q/exec'
};