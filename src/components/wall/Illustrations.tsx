import React from 'react';

/** Original diagram of binary inputs and a threshold unit. */
export function Neuron() {
  return (
    <svg viewBox="0 0 226 118" className="neuron" role="img" aria-label="Three inputs converging on a threshold neuron">
      <defs>
        <marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5 0 10 3 5Z" fill="#332d23" />
        </marker>
      </defs>
      <g fill="none" stroke="#332d23" strokeWidth="1.25" markerEnd="url(#tip)">
        <path d="M30 21H61Q67 21 75 28L109 49"/>
        <path d="M30 59H106"/>
        <path d="M30 97H61Q67 97 75 90L109 69"/>
        <path d="M151 59H207"/>
      </g>
      <g fill="none" stroke="#332d23" strokeWidth="1.6">
        <circle cx="23" cy="21" r="7"/><circle cx="23" cy="59" r="7"/><circle cx="23" cy="97" r="7"/>
        <circle cx="129" cy="59" r="22.3"/>
        <path d="M125 37V81M125 59H132V52H142M118 55V63M114 59H122"/>
      </g>
      <g fill="#28231c" style={{ font: 'italic 14px Georgia, serif' }}>
        <text x="38" y="16">x₁</text><text x="38" y="54">x₂</text><text x="38" y="92">x₃</text>
        <text x="126" y="30">θ</text><text x="179" y="52">y</text>
      </g>
      <text x="147" y="107" style={{ font: '12px var(--typewriter)' }} fill="#3c372f">Fig. 1</text>
    </svg>
  );
}

export function PencilRing() {
  return (
    <svg aria-hidden="true" className="pencil-ring" viewBox="0 0 82 40" fill="none" stroke="currentColor">
      <path d="M62 7C40-1 0 6 3 22S66 42 78 21C85 7 42-1 16 11" strokeWidth="2.4" />
      <path d="M59 3C34 1 4 11 6 24S59 38 76 25" strokeWidth="1.2"/>
    </svg>
  );
}

export function Question({ text }: { text: string }) {
  return (
    <div className="paper-question">
      <i className="tape" aria-hidden="true" />
      <div>
        {text}
        <svg aria-hidden="true" viewBox="0 0 146 16" stroke="#ab2c23" fill="none" strokeLinecap="round">
          <path d="M3 11Q60 2 139 5" strokeWidth="2.7" />
          <path d="M22 14Q76 8 131 10" strokeWidth="1.75" />
        </svg>
      </div>
    </div>
  );
}
