# Static frontend source

`web/dist` holds the customer/admin static frontend. Shared food images are in `mobile/assets` to keep the source archive compact. The .NET backend serves the complete customer frontend and is the recommended way to run it. For static layout development, `python3 tools/preview.py` serves the images from their shared location; set the real API origin in `site-config.js` and allow that frontend origin on the development API. No account/order database is simulated.
