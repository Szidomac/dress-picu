/**
 * DRESS-PICU – Konfiguráció
 *
 * Ide illessze be a közzétett Google Apps Script Web App URL-jét
 * (amit az "Új üzembe helyezés" / "Deploy" lépés után kap meg).
 * Példa: 'https://script.google.com/macros/s/AKfycbx.../exec'
 */
window.DRESS_PICU_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzmZNyJhbZEQA4DX-TwCWDeGLx846EOX-kq3XbE6PiL6SiZB0Y_e5bDm5j9ZL6ilqQ0/exec',

  // Képtömörítési paraméterek (kliensoldali Canvas tömörítés)
  IMAGE_MAX_DIMENSION: 1600,
  IMAGE_JPEG_QUALITY: 0.8,

  // Hálózati időkorlátok (ms)
  GET_TIMEOUT_MS: 25000,
  POST_BEVONAS_TIMEOUT_MS: 45000,
  POST_KOVETES_TIMEOUT_MS: 90000,

  // 6 vizsgált testtájék (Napi_kovetes fotóoszlopok)
  PHOTO_REGIONS: [
    {
      key: 'tarkotajek',
      region: 'Tarkótájék',
      label: 'Tarkótájék',
      column: 'D',
      hint: 'Hátul, a fej / nyakszirt területe'
    },
    {
      key: 'keresztcsont',
      region: 'Keresztcsont',
      label: 'Keresztcsont',
      column: 'I',
      hint: 'Keresztcsonti (sacrum) terület'
    },
    {
      key: 'sarok_jobb',
      region: 'Sarok_Jobb',
      label: 'Jobb sarok',
      column: 'E',
      hint: 'Jobb oldali saroktájék'
    },
    {
      key: 'sarok_bal',
      region: 'Sarok_Bal',
      label: 'Bal sarok',
      column: 'F',
      hint: 'Bal oldali saroktájék'
    },
    {
      key: 'konyok_jobb',
      region: 'Könyök_Jobb',
      label: 'Jobb könyök',
      column: 'G',
      hint: 'Jobb oldali könyöktájék'
    },
    {
      key: 'konyok_bal',
      region: 'Könyök_Bal',
      label: 'Bal könyök',
      column: 'H',
      hint: 'Bal oldali könyöktájék'
    }
  ]
};
