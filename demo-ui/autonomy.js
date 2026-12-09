// Autonomy wording shared by the renderer (app.js inputInstructions) and the EasyCode prompt (easycode-design.js).
// Chats never ask the user. A decision goes to the boss chat; only a sign-in or credentials may reach the user.
(function (root) {
  const BLOCKED = 'BLOCKED:'; // a chat that cannot decide ends its answer with one "BLOCKED: <question>" line; the boss chat answers it
  const DECIDE = 'Do not ask the user questions. If something is unclear, choose the safest reasonable option, state the assumption in one line, and keep going. '
    + 'If a decision truly cannot be made without the boss, end your answer with one line "' + BLOCKED + ' <your question>" and stop; your boss chat answers it. '
    + 'Only a sign-in or credentials you cannot get yourself may go to the user, as a final [ask-user: ...] tag; for several credential values also add one line starting with @input and a JSON object with a "questions" list before it.';
  const inputBlock = () => '\n\nRelay input requests (missing user data):\n' + DECIDE + ' Do not send unfinished work to other steps while a question is open.';
  const api = { BLOCKED, DECIDE, inputBlock };
  if (typeof module !== 'undefined') module.exports = api; else root.RelayAutonomy = api;
})(typeof window !== 'undefined' ? window : globalThis);
