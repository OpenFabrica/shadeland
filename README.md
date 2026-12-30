# Shadeland

[Open it in your browser](https://openfabrica.github.io/shadeland/)

![A painted tropical island with cliffs, beaches and palms, and the sculpting tools at the left](screenshot.jpg)

A hand-painted tropical island that you can reshape while you look at it. The land, the plants and the moving sea are generated in code and painted by WebGL 2 shaders. There is no framework, no library and no image, model or sound file.

- **Sculpt:** raise, lower, push, smooth or flatten the land, lift cliffs, dig ponds. Waves, foam, shadows and plants follow the new shape.
- **Paint and place:** sand, meadow and bare rock, then stones, sea stacks, palms, trees, bushes, shells and houses. Houses stand on posts, so they also fit slopes and shallow water. Gulls circle over the coast.
- **Look around:** drag to turn, Shift + right-drag to move, scroll to come closer, double-click to fly to a spot and back.
- **Your own sky:** the sun stands where it stands for you now, and clouds, wind, rain, snow and fog follow your local weather. After dark there are stars, a moon and lit windows. The page asks for your location, rounds it to about 11 km and sends it to [Open-Meteo](https://open-meteo.com/) for the weather. The rounded place stays in your browser for the next visit. Without it, the sun follows your clock. Move a light or weather slider to take over.
- **Listen:** the surf is synthesised from the same waves you see, so it breaks, runs up and drains with them, and grows as you come closer. It starts with your first click; press M to mute it.
- **Keep it:** undo and redo, save in the browser, download as a file, or grow a new island from a seed.
- **Share it:** one click copies the picture and a short text with a link to an island from the same seed, ready to paste into a post on X. Another one films the tab, menu included, with the sound of the surf. It goes from view to view until you take over, and downloads an MP4.
- **Read it in your language:** English or Simplified Chinese. The page follows the browser, and you can switch at the bottom of the panel.

Shadeland is made for desktop browsers with WebGL 2.

## Run it locally

With [Node.js](https://nodejs.org) installed, run `node serve.mjs` and open the address it prints. There is nothing to install or build.

## License

[MIT](LICENSE)
