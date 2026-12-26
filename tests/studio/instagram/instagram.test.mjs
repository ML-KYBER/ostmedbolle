import { chromium } from '../../support/browsers.mjs';
import { importPlaces, startSignedIn } from '../../support/studio-server.mjs';
import { answerAsMember } from '../../support/studio-client.mjs';
import { check, finish, jpegInfo, makeJpeg, withExif } from './common.mjs';
import { mainSuite } from './making-and-sharing-the-card.mjs';
import { touchSuite } from './by-touch.mjs';
import { nightSuite } from './at-night.mjs';

async function run() {
  const server = await startSignedIn();
  try {
    importPlaces(server.env);
    const places = (await answerAsMember(server, 'steder')).body.steder;
    let chosen = null;
    for (const entry of places) {
      const full = (await answerAsMember(server, 'sted', `&id=${entry.id}`)).body.sted;
      const priced = full.besog.find(item => item.pris !== null);
      if (priced) {
        chosen = { place: full, visit: priced };
        break;
      }
    }
    if (!chosen) throw new Error('no priced visit in the data');
    const { place, visit } = chosen;
    visit.place = place;
    const probe = await chromium.launch();
    const scratch = await probe.newPage();
    const plain = await makeJpeg(scratch, 400, 300);
    await probe.close();
    const red = withExif(plain, 1);
    check(
      'the test photo carries a GPS block',
      red.includes(Buffer.from('Exif')) && jpegInfo(red).markers.includes(0xe1),
    );
    await mainSuite('chromium', server, visit, place, red);
    await mainSuite('webkit', server, visit, place, red);
    await touchSuite('chromium', server, visit, red);
    await touchSuite('webkit', server, visit, red);
    await nightSuite(server);
  } finally {
    server.stop();
  }
  finish();
}

run().catch(error => {
  check('the suite runs to the end', false, error.message);
  finish();
});
