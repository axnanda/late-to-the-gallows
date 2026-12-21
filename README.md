# Late to the Gallows

![A patched-up red ship crossing a ringed, candle-coloured planet](xbox/images/SplashScreen.png)

A space western about a bounty hunter who loses four days to every jump while everyone else loses years.

It plays with a controller, keyboard and mouse, or touch. There is nothing to install or build. With Node.js on your machine, start it and open http://localhost:8080:

```bash
node tools/serve.mjs
```

To play in its own window, on a Mac, Windows or Linux:

```bash
cd desktop
npm install
npm start
```

## Where things are

- `js/story.js` holds every line of dialogue, every price and every number of years
- `js/flight.js` holds flying, fighting and the six chases
- `js/ships.js`, `js/world.js` and `js/portraits.js` draw the ships, places and faces
- `js/audio.js` is the band
- `desktop/` wraps the game in a Windows, Mac or Linux window
- `xbox/README.md` is the route to an Xbox playtest on PC

three.js and the fonts are included with their licences in `vendor/` and `fonts/`.
