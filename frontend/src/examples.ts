export interface Example {
  name: string;
  category: string;
  description: string;
  code: string;
}

export const EXAMPLES: Example[] = [
  {
    name: 'Fibonacci & Arrays',
    category: 'Recursion',
    description: 'Functions, recursion, Call Stack, FOR loop & arrays',
    code: `# MiniLang v2.0 — Functions, Recursion & Arrays
FUNC fib(n)
  IF n <= 1
    RETURN n
  END
  RETURN fib(n - 1) + fib(n - 2)
END

SET seq = []
FOR i = 0 TO 7
  PUSH(seq, fib(i))
END

PRINT "Fibonacci sequence:"
PRINT seq
PRINT "Count: " + STR(LEN(seq))
`,
  },
  {
    name: 'Macro Preprocessor (MNT / MDT / ALA)',
    category: 'Phase 0',
    description: 'MACRO/MEND definitions, positional parameters & expansion',
    code: `# Phase 0 Macro Preprocessor Demo
MACRO PRINT_PAIR(label, val)
  PRINT label + ": " + STR(val)
MEND

MACRO SQUARE_AND_SHOW(x)
  SET _sq = (x) * (x)
  PRINT_PAIR("Square", _sq)
MEND

SET base = 9
SQUARE_AND_SHOW(base)
SQUARE_AND_SHOW(12)
`,
  },
  {
    name: 'Three-Address Code & Optimizer',
    category: 'IR / TAC',
    description: 'Constant folding, algebraic rules & dead code pruning',
    code: `# Inspect the Optimizer (IR) tab to see 4 optimization passes!
SET a = 3 + 4 * 5
SET b = (100 - 20) / 4
SET c = a + 0
SET d = b * 1
SET zeroed = d * 0
SET flag = NOT FALSE AND TRUE

PRINT a
PRINT b
PRINT c
PRINT d
PRINT zeroed
PRINT flag
`,
  },
  {
    name: 'Bubble Sort (Step Debug)',
    category: 'Debugger',
    description: 'In-place array sorting — click Step Debug to watch swaps',
    code: `# Bubble Sort — click "Step Debug" to trace swaps live
SET arr = [42, 17, 93, 8, 25, 61]
SET n = LEN(arr)
PRINT "Before: " + STR(arr)

FOR i = 0 TO n - 2
  FOR j = 0 TO n - i - 2
    IF arr[j] > arr[j + 1]
      SET tmp = arr[j]
      SET arr[j] = arr[j + 1]
      SET arr[j + 1] = tmp
    END
  END
END

PRINT "After:  " + STR(arr)
`,
  },
  {
    name: 'Factorial & Stack Frames',
    category: 'Call Stack',
    description: 'Demonstrates local variable isolation & recursion depth',
    code: `# Recursive Factorial with Scoped Symbol Table
FUNC factorial(n)
  IF n <= 1
    RETURN 1
  END
  SET sub = factorial(n - 1)
  RETURN n * sub
END

SET result = factorial(6)
PRINT "6! = " + STR(result)
`,
  },
  {
    name: 'Primes & Control Flow',
    category: 'Control Flow',
    description: 'Prime finder + ELIF grading chain with BREAK',
    code: `# Prime numbers up to 25 using FOR & BREAK
SET primes = []

FOR n = 2 TO 25
  SET isPrime = TRUE
  FOR d = 2 TO n - 1
    IF n % d == 0
      SET isPrime = FALSE
      BREAK
    END
  END
  IF isPrime
    PUSH(primes, n)
  END
END

PRINT "Primes: " + STR(primes)

SET score = 84
IF score >= 90
  PRINT "Grade: A"
ELIF score >= 80
  PRINT "Grade: B"
ELSE
  PRINT "Grade: C"
END
`,
  },
  {
    name: 'Semantic Warnings',
    category: 'Checks',
    description: 'Non-blocking unused variable & unreachable code warnings',
    code: `# Semantic warnings are flagged without blocking execution
SET unusedBonus = 999

FUNC greet(user)
  RETURN "Hello, " + user
  PRINT "This line is unreachable!"
END

PRINT greet("Examiner")
`,
  },
  {
    name: 'Syntax Error Recovery',
    category: 'Diagnostics',
    description: 'Lexical & syntax error reporting with click-to-jump line links',
    code: `# Missing END keyword (syntax error)
IF TRUE
  PRINT "inside if"
  IF FALSE
    PRINT "nested"
  END
`,
  },
];
