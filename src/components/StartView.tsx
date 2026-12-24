import React from 'react';
import { ArrowUpRight, Bookmark, Clock3, FolderOpen, Search } from 'lucide-react';
import { NOW } from '../lib/data';
import { IDEAS } from '../lib/primer';
import { termById } from '../lib/files';
import { Link } from './kit';
import '../styles/reading.css';
import type { Graph } from '../lib/types';

const examples = { from: 'turing-asks-the-question', to: 'eliza' };
export interface StartViewProps { graph: Graph }

export default function StartView({ graph }: StartViewProps) {
  return (
    <div className="reading-page board-guide-page">
      <div className="section-lead">
        <h1>Board guide</h1>
        <Link className="ctl" to={{ view: 'landing' }}>Open the board <ArrowUpRight size={16} /></Link>
      </div>
      <section id="read">
        <h2>Follow a red thread</h2>
        <p>Pick an era on the <Link to={{ view: 'landing' }}>evidence board</Link>. Every pinned card opens an event and its sources. Select a red string to see why two events belong together.</p>
        <p>Try <Link to={{ view: 'landing', era: 1943, clue: examples }}>the Turing test and ELIZA</Link>. Would a convincing conversation be enough to prove a machine understands you?</p>
        <p>Some threads track the development of an idea. Others compare two approaches. Events after {NOW} are <Link to={{ view: 'horizon' }}>possible scenarios</Link> with illustrative dates.</p>
      </section>
      <section id="begin">
        <h2>Explore the record</h2>
        <ul className="guide-list">
          <li><Search size={20} /><span>Press <kbd>/</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd> to search for an event, person or term. On a Mac, use <kbd>⌘</kbd> + <kbd>K</kbd>.</span></li>
          <li><Bookmark size={20} /><span>Save events in this browser. Switch from Brief to Full on an event page for additional detail and sources.</span></li>
          <li><Clock3 size={20} /><span>Filter the <Link to={{ view: 'archive' }}>timeline</Link> by era or topic, or check <Link to={{ view: 'latest' }}>the latest events</Link>.</span></li>
          <li><FolderOpen size={20} /><span>Open a <Link to={{ view: 'leads' }}>case file</Link> to follow one question across eras. On the <Link to={{ view: 'board' }}>connections board</Link>, use arrow keys to move and Enter to open a card.</span></li>
        </ul>
      </section>
      <section id="ideas">
        <h2>AI in plain words</h2>
        {IDEAS.map(idea => (
          <section key={idea.term} id={'idea-' + idea.term} className="guide-idea">
            <h3><Link to={{ view: 'term', id: idea.term }}>{termById[idea.term]?.term || idea.term} <ArrowUpRight size={16} /></Link></h3>
            <p>{idea.plain}</p>
            <div className="crosslinks">
              {idea.cards.map(id => <Link key={id} to={{ view: 'card', id }}>{graph.index[id].year} · {graph.index[id].title}</Link>)}
            </div>
          </section>
        ))}
      </section>
      <section id="words">
        <h2>More ways in</h2>
        <p>Look up a term in the <Link to={{ view: 'glossary' }}>glossary</Link>, find a <Link to={{ view: 'files' }}>person or organisation</Link>, or <Link to={{ view: 'machines' }}>run a historical program</Link> in your browser.</p>
      </section>
    </div>
  );
}
