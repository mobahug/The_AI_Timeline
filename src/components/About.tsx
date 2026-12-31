import React from 'react';
import { ExternalLink } from 'lucide-react';
import photos from '../../data/photos.json';
import { AS_OF, dayText, events, links, projections } from '../lib/data';
import { BASE } from '../lib/url';
import { pageTitle, shell } from '../lib/styles';
import { Link, PageHead } from './kit';

const bySubject = [...photos].sort((a, b) => a.subject.localeCompare(b.subject, 'en'));

function licenceUrl(name: string) {
  const match = name.match(/^CC (BY(?:-SA)?) (\d\.\d)/);
  if (match) return 'https://creativecommons.org/licenses/' + match[1].toLowerCase() + '/' + match[2] + '/';
  if (name === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  return 'https://creativecommons.org/publicdomain/mark/1.0/';
}

function About() {
  return (
    <div style={shell('read')} className="about-page">
      <PageHead eyebrow={'Updated ' + dayText(AS_OF)} title="About the board" h1Style={pageTitle('detail')} />
      <section>
        <h2>Reading the evidence</h2>
        <p>Explore {events.length - projections.length} events in the history of artificial intelligence. Open a card for its sources or follow a red thread to see how two events relate.</p>
        <p>Each of the {links.length} connections has an editorial explanation. Some trace a direct influence. Others compare two approaches to the same problem or explain the reasoning behind a future scenario.</p>
        <p>Start with the <Link to={{ view: 'landing' }}>evidence board</Link> for highlights, browse the <Link to={{ view: 'archive' }}>timeline</Link> for the full record or <Link to={{ view: 'leads' }}>follow one investigation</Link> across eras.</p>
      </section>
      <section>
        <h2>What counts as evidence?</h2>
        <p>Each historical entry links to its sources. A quoted sentence lets you check what the source actually says. In an event file, choose Full to read the supporting material, figures and all citations.</p>
        <p>Entries with a confidence label are <Link to={{ view: 'horizon' }}>scenarios</Link>. Their dates are illustrative. Each carries an explanation of what might bring it about.</p>
      </section>
      <section>
        <h2>Updates and corrections</h2>
        <p>See <Link to={{ view: 'latest' }}>recent events</Link>, check the <Link to={{ view: 'corrections' }}>corrections register</Link> or follow changes in your feed reader with <a href={BASE + 'feed.xml'}>Atom</a>.</p>
        <p>The <Link to={{ view: 'latest', hash: 'news' }}>news desk</Link> checks publisher feeds several times a day, including company announcements. Rules group the headlines and match them to names; no person has reviewed them. The headlines belong to their publishers. Editors review the sources and connections before adding an event to the historical record or Atom feed.</p>
        <p>The site uses no analytics or cookies. Display settings and saved events stay in this browser.</p>
      </section>
      <section id="licence">
        <h2>Reuse and attribution</h2>
        <p>Original writing is licensed under <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>. The <a href="https://github.com/mobahug/The_AI_Timeline">code</a> uses the <a href="https://github.com/mobahug/The_AI_Timeline/blob/main/LICENSE">PolyForm Noncommercial licence</a>. Quotes belong to their publishers. Wikipedia extracts are <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> and link to the articles they come from.</p>
      </section>
      <section id="photographs">
        <h2>Image credits</h2>
        <p>Photographs and illustrations from Wikimedia Commons depict people, equipment and places associated with each entry. Some were taken years later. Images have been resized, converted to WebP and may be cropped or toned for display. Each retains the licence linked below.</p>
        <ul className="photo-credits">
          {bySubject.map(p => (
            <li key={p.id} id={'photo-' + p.id}>
              <img src={BASE + 'photos/' + p.id + '.webp'} loading="lazy" decoding="async" alt="" width="68" height="54" />
              <div>
                <a href={'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p.file.replace(/ /g, '_'))}>{p.subject} <ExternalLink size={13} aria-hidden /></a>
                <div>{p.artist} · <a href={licenceUrl(p.licence)}>{p.licence}</a></div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default React.memo(About);
