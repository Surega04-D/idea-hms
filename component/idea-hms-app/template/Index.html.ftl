<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#AFDBF5">
  <meta name="csrf-token" content="${ec.web.sessionToken?html}">
  <meta name="description" content="idea HMS — a simpler day at your clinic. Patients, appointments, clinical history and billing by Ideastone Technologies.">
  <title>idea HMS · Clinic workspace</title>
  <link rel="icon" type="image/svg+xml" href="/assets/diamond.svg">
  <link rel="stylesheet" href="/assets/app.css?v=0.2.0-care-login3">
  <link rel="stylesheet" href="/assets/refresh.css?v=0.2.0-menu3">
  <link rel="stylesheet" href="/assets/auth.css?v=0.2.0-care-login3">
  <script type="module" src="/assets/app.js?v=0.2.0-care-login4-auth-session1"></script>
</head>
<body>
  <div id="boot" class="boot"><idea-loader class="large" aria-label="Loading"></idea-loader><p>Opening your clinic workspace…</p></div>
  <div id="app"></div>
  <div id="overlay"></div>
  <div id="toast" role="status" aria-live="polite"></div>
  <div id="page-progress" aria-hidden="true"></div>
  <noscript>Enable JavaScript to use idea HMS.</noscript>
</body>
</html>
