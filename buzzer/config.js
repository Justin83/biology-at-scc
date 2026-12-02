// Game-show buzzer — client configuration.
// These values are public by design: the Supabase "publishable" key reaches only
// the buzz_* functions (see sql/001_buzzer.sql). No secrets here.
window.BUZZER_CONFIG = {
  SUPABASE_URL: "https://efxymeviokaocosmpqwf.supabase.co",
  SUPABASE_KEY: "sb_publishable_xoPXCFR7FN5X6as1E1tYAg_bmSpYMHE",
  // Backup polling while the live connection is up / down (seconds).
  POLL_LIVE_SECONDS: 15,
  POLL_OFFLINE_SECONDS: 2
};
