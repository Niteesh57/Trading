/**
 * Content of the "Release notes" dialog. This is the only file to edit for a new release:
 * bump `version` and `date`, then rewrite `sections` and (when status changes) `CONNECTORS`.
 * The dialog UI lives in components/ReleaseNotes and never needs to change.
 *
 * Section `type` is one of: 'new' | 'improved' | 'fixed'.
 * Connector `icon` is one of: 'claude' | 'chatgpt' | 'whatsapp' (see components/ReleaseNotes/ConnectorIcons.jsx).
 */

export const RELEASE = {
  version: '1.81',
  date: 'Nov 29, 2026',
  title: 'Voice assistant and guided stock research',
  summary:
    'Ask questions about a stock, hear the answers, and follow the figures on screen. Explore company reports, understand indicators and review the rules behind strategy signals.',
  sections: [
    {
      type: 'new',
      items: [
        {
          title: 'Voice chat, dictation and spoken replies',
          description:
            'Talk to the market assistant, dictate a question for editing, or turn on Read aloud for typed questions. A floating voice control lets you keep exploring the dashboard while the conversation continues.',
        },
        {
          title: 'Guided stock reports',
          description:
            'Ask about analyst ratings, major shareholders, financial statements, estimates or options activity. The assistant opens the relevant stock tab and highlights the rows and figures as it explains them.',
        },
        {
          title: 'Financial comparisons and follow-up questions',
          description:
            'Compare fiscal periods, then ask about revenue, profit margin, expenses or debt. Follow-up questions keep the last confirmed stock and reporting periods in context.',
        },
        {
          title: 'Chart and indicator explanations',
          description: 'Ask what an indicator means, how it is calculated or what its current reading shows. Answers use the chart’s actual settings, computed values and indicator-library formulas, with sources in the transcript.',
        },
        {
          title: 'Understand strategy signals',
          description: 'Ask why a strategy showed a Buy or Sell marker. Review the executable rules and conditions behind the simulated event, including the selected trade or crosshair bar.',
        },
      ],
    },
    {
      type: 'improved',
      items: [
        {
          title: 'Saved voice preferences',
          description: 'Preview available voices and save your choice to your account. The assistant prefers Microsoft Christopher Online (Natural) when available and falls back to voices supported on your device or speech provider.',
        },
        {
          title: 'Natural spoken figures',
          description: 'Dates, large share counts and financial amounts are read in a more natural form while the original evidence stays in the transcript.',
        },
        {
          title: 'Workspace-aware walkthroughs',
          description: 'The transcript moves aside when it covers a highlighted item. Ask about the current chart, stock list, events or news without losing your place.',
        },
        {
          title: 'Stock and strategy research in conversation',
          description: 'Open a stock by name, compare historical strategy results, or apply an identified strategy to the chart. Research and simulations include their supporting sources and limitations.',
        },
      ],
    },
    {
      type: 'fixed',
      items: [
        {
          title: 'Questions cut short by speech recognition',
          description: 'Voice input waits for two seconds of silence before submitting. Speaking again during that pause continues the same question; ending voice chat discards a pending utterance.',
        },
      ],
    },
  ],
};
export const CONNECTORS = {
  title: 'Connectors',
  description: 'Bring Advanced Formula into the tools you already use.',
  items: [
    {
      id: 'claude',
      icon: 'claude',
      name: 'Claude',
      hint: 'Connect this website to Claude to ask questions about your portfolio and get insights on your holdings and watchlists.',
    },
    {
      id: 'chatgpt',
      icon: 'chatgpt',
      name: 'ChatGPT',
      hint: 'Connect this website to ChatGPT to review your portfolio, strategies and market data in a conversation.',
    },
    {
      id: 'whatsapp',
      icon: 'whatsapp',
      name: 'WhatsApp',
      hint: 'Get portfolio insights and price alerts from this website straight to your WhatsApp.',
    },
  ],
};
