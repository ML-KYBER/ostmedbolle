# Performance

## The habits

- **Only what is needed.** three.js on the visits that show the intro, a game when it is chosen, the map's frame at the castle, the shadows with the sun, the walking network with the first route.
- **The first picture needs no script.** What a script fills in later has its height reserved from the start, so nothing jumps. It waits for one stylesheet, not for one per part.
- **Every module is known at once.** A page names all the modules it starts with, so a slow line pays for one round trip and not for one per level of imports. They come at low priority, after the fonts and the styles. The tower, the galaxy and the simulator also name the scene they fetch right after their start.
- **Read, then write.** A frame reads all its measures before it writes. Sizes are kept and read again on a resize, not in every frame.
- **Move on the compositor.** Menus and cards move with transform, opacity and filter. Night is other colour values, never a filter over the page.
- **Rest.** What has left the screen stops. A house starts its motions when the walker has stopped.
- **Phones get their own cut.** The dive into the map has fewer clouds, less zoom and no blur. Apart from the map and the Bollenaut in the tower, a canvas never uses more than two pixels per point.

## Measured

Lighthouse 13.9.1 on the live site, 22 and 23 December 2026, Chrome 156, the middle of three runs in an empty browser. The phone is Lighthouse's own: a mid-range model on slow 4G with the processor slowed down four times.

| Page                            | Phone | Computer | First content | Main content |   Busy |     Sent | Requests |
| ------------------------------- | ----: | -------: | ------------: | -----------: | -----: | -------: | -------: |
| Front page with the space intro |    87 |      100 |         1.4 s |        2.5 s | 381 ms | 1,154 KB |      112 |
| Front page, the town            |    78 |       99 |         1.4 s |        4.8 s | 226 ms |   783 KB |      136 |
| Bollekortet                     |   100 |      100 |         1.1 s |        1.1 s |  69 ms | 1,444 KB |      100 |
| Bolleindekset                   |    99 |      100 |         0.9 s |        2.3 s |   0 ms |   310 KB |       53 |
| Bollebørsen                     |    98 |      100 |         0.9 s |        2.4 s |   0 ms |   275 KB |       43 |
| Bollegalaksen                   |    95 |      100 |         0.9 s |        0.9 s | 249 ms |   399 KB |       27 |
| Bolletårnet                     |    90 |      100 |         0.9 s |        0.9 s | 404 ms |   555 KB |       88 |
| Bollehavet                      |    98 |      100 |         1.1 s |        1.1 s | 177 ms | 1,078 KB |      208 |
| Bydelskampen                    |    99 |      100 |         0.9 s |        2.3 s |   0 ms |   253 KB |       36 |
| Bollesimulatoren                |    73 |       97 |         0.9 s |        4.3 s | 485 ms |   568 KB |       92 |
| Bollehoroskopet                 |   100 |      100 |         0.9 s |        0.9 s |   0 ms |   237 KB |       29 |
| Bolleregnskabet                 |    99 |      100 |         0.9 s |        2.0 s |   0 ms |   235 KB |       22 |

The two lowest have the same reason: their largest text waits for the scripts. In the town it is the question at the gate, in the bakery the baker's first line. The first picture stands within 1.4 seconds on both.

Best practices is 100 everywhere. SEO is 66 to 69, because every page asks not to be listed. That is on purpose: somebody who searches for Bolle med Ost should find their own site.

At night the town holds 60 frames a second at every stop in WebKit with iPhone settings, with a 95th percentile frame of 18 ms on a walk.
