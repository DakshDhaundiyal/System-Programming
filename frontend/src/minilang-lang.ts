import {
  StreamLanguage,
  StringStream,
} from '@codemirror/language';

const KEYWORDS = new Set([
  'SET', 'PRINT', 'IF', 'ELIF', 'ELSE', 'END',
  'WHILE', 'FOR', 'TO', 'STEP', 'BREAK', 'CONTINUE',
  'FUNC', 'RETURN', 'MACRO', 'MEND',
  'AND', 'OR', 'NOT', 'TRUE', 'FALSE',
]);

const BUILTINS = new Set(['LEN', 'TYPE', 'STR', 'INT', 'PUSH', 'POP']);

interface MiniLangState {
  inString: boolean;
}

const miniLangStreamParser = {
  startState(): MiniLangState {
    return { inString: false };
  },

  token(stream: StringStream, _state: MiniLangState): string | null {
    if (stream.eatSpace()) return null;

    if (stream.match('#')) {
      stream.skipToEnd();
      return 'cm-minilang-comment';
    }

    if (stream.match('"')) {
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '\\' && !stream.eol()) {
          stream.next();
          continue;
        }
        if (ch === '"') break;
      }
      return 'cm-minilang-string';
    }

    if (stream.match(/^[0-9]+\.[0-9]+/)) return 'cm-minilang-number';
    if (stream.match(/^[0-9]+/)) return 'cm-minilang-number';

    if (stream.match('>=') || stream.match('<=') || stream.match('==') || stream.match('!=')) {
      return 'cm-minilang-operator';
    }
    if (stream.match(/^[+\-*/%><=]/)) return 'cm-minilang-operator';
    if (stream.match(/^[()[\],]/)) return 'cm-minilang-delimiter';

    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (word === 'TRUE' || word === 'FALSE') return 'cm-minilang-boolean';
      if (word === 'MACRO' || word === 'MEND') return 'cm-minilang-macro';
      if (KEYWORDS.has(word)) return 'cm-minilang-keyword';
      if (BUILTINS.has(word)) return 'cm-minilang-builtin';
      return 'cm-minilang-identifier';
    }

    stream.next();
    return null;
  },
};

export const miniLangLanguage = StreamLanguage.define(miniLangStreamParser);
