# MiniLang v2.0 — Academic Language Processor & Visual IDE

> A production-grade, zero-dependency C++17 interpreter, macro preprocessor, IR optimizer, and time-travel debugger paired with an interactive React & TypeScript visual IDE for System Programming.

[![C++17](https://img.shields.io/badge/Language-C%2B%2B17-00599C?logo=c%2B%2B)](https://isocpp.org/)
[![React 19](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript-61DAFB?logo=react)](https://react.dev/)
[![Tests](https://img.shields.io/badge/Unit%20Tests-60%2F60%20Passing-brightgreen)]()
[![System Programming](https://img.shields.io/badge/Curriculum-SP%20%26%20Compiler%20Design-orange)]()
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## 📌 Executive Summary

**MiniLang v2.0** is an end-to-end language processing platform designed specifically for university **System Programming (SP)** and **Compiler Design** curricula. Built strictly without external parsing or lexing generators (no Flex/Bison/LLVM), it implements every foundational concept from classic literature (John Donovan, D. M. Dhamdhere, Aho-Ullman):

1. **Pre-compilation**: A Phase 0 two-pass Macro Preprocessor with standard MNT, MDT, and ALA tables.
2. **Analysis Phases**: Character-by-character DFA scanner, recursive-descent LL(1) parser with panic-mode recovery, and a multi-rule static semantic analyzer.
3. **Synthesis & Optimization**: Three-Address Code (TAC/IR) quadruples generation and an iterative 4-pass compiler optimization engine.
4. **Execution & Instrumentation**: Lexically scoped runtime with activation records, call stack safeguards, and an omniscient Time-Travel Step Debugger.
5. **Interactive Visualization**: Modern React 19 UI featuring dynamic SVG Abstract Syntax Trees, real-time Lexer DFA state machines, and synchronized step execution.

---

## 🎬 Quick Presentation / PPT Script Context (Prompt-Ready)

> **💡 Note for Claude / AI Presentation Makers:** Use the slide blueprint below to generate presentation slides, speaker scripts, or viva talking points. Each slide includes the key message, technical details, and speaking notes.

### Slide 1: Title & Introduction
- **Slide Title**: MiniLang v2.0: A Complete Language Processor & Visual Studio
- **Subtitle**: Bridging Classical System Programming Concepts with Modern Web Visualizations
- **Talking Points**: Introduce the project as a zero-dependency C++17 language processing suite created to model every stage of compilation and interpretation, from macro expansion to IR optimization and time-travel debugging.

### Slide 2: The Core Problem & Motivation
- **Slide Title**: Why Build MiniLang from Scratch?
- **Key Concepts**: Industrial tools like LLVM, GCC, or Flex/Bison hide internal data structures behind black-box APIs.
- **Talking Points**: MiniLang opens the black box. Every intermediate data structure—Macro Name Table, Token Stream, Abstract Syntax Tree, Symbol Table, and Intermediate Representation Quadruples—is serialized, measured, and visually exposed in real time.

### Slide 3: End-to-End System Architecture
- **Slide Title**: The 6-Phase Translation Pipeline
- **Key Flow**: Source → Phase 0 (Macro Preprocessor) → Phase 1 (Lexical Scanner) → Phase 2 (Recursive-Descent Parser) → Phase 3 (Static Semantic Analyzer) → Phase 4 (TAC Quadruples & 4-Pass Optimizer) → Phase 5 (AST Interpreter & Time-Travel Engine).
- **Talking Points**: Walk through the decoupled client-server architecture: C++17 engine running via standard streams, Node.js backend sandbox, and React TypeScript frontend.

### Slide 4: Feature 1 — Phase 0 Macro Preprocessor
- **Slide Title**: Macro Expansion: MNT, MDT, and Positional ALAs
- **Key Concepts**: Two-pass macro preprocessor, parameter replacement (`&1`, `&2`), nesting, and macro-expansion time vs run time.
- **Talking Points**: Explain how `#MACRO` definitions are indexed in the Macro Name Table (MNT), their body stored in the Macro Definition Table (MDT), and positional arguments mapped using an Argument List Array (ALA), matching Donovan's classic algorithm.

### Slide 5: Feature 2 — Scoped Functions & Call Stack
- **Slide Title**: Functions, Lexical Scoping & Activation Records
- **Key Concepts**: First-class functions, parameter passing, return semantics, runtime activation records (`Frame`), lexical parent pointer chaining.
- **Talking Points**: Explain how MiniLang supports deep recursion (e.g., Factorial, Fibonacci) with recursive depth safeguards to prevent stack overflow.

### Slide 6: Feature 3 — Three-Address Code (TAC) & 4-Pass Optimizer
- **Slide Title**: Intermediate Representation & Code Optimization
- **Key Concepts**: Linearization of tree nodes into quads (`op`, `arg1`, `arg2`, `result`). 4 optimization passes: Constant Folding, Algebraic Identities, Copy Propagation, Dead Code Elimination.
- **Talking Points**: Show how high-level code is transformed into machine-independent instructions and how optimizer passes eliminate redundant calculations and dead temporaries, reporting percentage efficiency gains.

### Slide 7: Feature 4 & 5 — Semantic Analysis & Step Debugger
- **Slide Title**: Static Safety & Omniscient Time-Travel Debugging
- **Key Concepts**: 7 compile-time semantic errors, 4 static warnings, snapshot-based time-travel execution recording.
- **Talking Points**: Emphasize developer feedback: catching type mismatches and dead code before execution, and the ability to step forward, backward, into, and over instructions to inspect variable state changes.

### Slide 8: Feature 6 & 7 — Modern Features & Visual Graph Engines
- **Slide Title**: Interactive Visualizations & Language Ergonomics
- **Key Concepts**: Dynamic arrays (`LEN`, `PUSH`, `POP`, `TYPE`), SVG AST Visualizer, and Lexer Finite Automata (DFA) state tracker.
- **Talking Points**: Highlight educational value: students and professors can click any token to inspect its DFA state transition or zoom into the AST tree to see exact operator precedence hierarchy.

### Slide 9: Verification, Testing & Academic Rigor
- **Slide Title**: Verification: 60/60 Unit Tests & Clean Architecture
- **Key Concepts**: 100% pass rate across 60 unit tests covering edge cases, recursion limits, optimizer passes, and error recovery.
- **Talking Points**: Mention reliability, memory safety (C++ RAII, smart pointers), and zero memory leaks.

### Slide 10: Conclusion & Takeaways
- **Slide Title**: Summary of Accomplishments
- **Key Metrics**: 7 core features, 6 compiler phases, 60 unit tests, 1 unified interactive dashboard.
- **Talking Points**: Reiterate that MiniLang turns abstract compiler theory into a live, observable, tangible software engineering artifact.

---

## 🌟 The Core 7 System Programming Innovations

MiniLang v2.0 is built around 7 core architectural pillars designed for maximum academic and practical marks:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   MiniLang v2.0 Architecture                           │
└────────────────────────────────────────────────────────────────────────────────────────┘
  Source Code 
      │
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 0   │ ────► │ Macro Preprocessor (MNT, MDT, ALA, Positional Params)     │
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │ Expanded Source
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 1   │ ────► │ Lexer DFA Scanner (Tokens, RegEx, State Transition Graph)│
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │ Token Stream
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 2   │ ────► │ Recursive-Descent Parser (LL(1) CFG, AST Tree, Panic-Mode)│
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │ Abstract Syntax Tree (AST)
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 3   │ ────► │ Semantic Analyzer (7 Static Errors + 4 Static Warnings)  │
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │ Validated AST
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 4   │ ────► │ IR Generation (TAC Quads) ─► 4-Pass Optimizer Engine     │
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │ Optimized AST / IR
      ▼
 ┌─────────────┐       ┌──────────────────────────────────────────────────────────┐
 │   PHASE 5   │ ────► │ Runtime Interpreter & Omniscient Time-Travel Debugger    │
 └─────────────┘       └──────────────────────────────────────────────────────────┘
      │
      ▼
  JSON Payload to Frontend Dashboard (AST SVG, DFA, Symbols, Debugger Snapshots)
```

### 1. Phase 0 Macro Preprocessor (System Programming Classic)
- **Concept**: Pre-translation source-to-source transformation.
- **Data Structures**:
  - **MNT (Macro Name Table)**: Stores macro names, parameter counts, and entry pointers to MDT.
  - **MDT (Macro Definition Table)**: Stores normalized macro bodies with positional indices (`&1`, `&2`).
  - **ALA (Argument List Array)**: Binds actual arguments to formal dummy parameters at each invocation site.
- **UI Exposure**: Live interactive view displaying MNT, MDT, and ALA tables alongside original and expanded code.

### 2. Scoped Functions, Deep Recursion & Activation Call Stack
- **Concept**: First-class procedures, parameter passing, and dynamic call frames.
- **Implementation**:
  - Hierarchical scope trees with parent scope pointers.
  - Runtime `Frame` activation records recording function name, return IP, and local symbol tables.
  - Stack overflow safety guard capped at 500 activation frames.
  - Supports recursive algorithms (e.g., recursive Fibonacci, Euclidean GCD, Factorial).

### 3. Three-Address Code (TAC) & 4-Pass Optimizer
- **Concept**: Intermediate Code Generation and machine-independent optimization.
- **Quadruple Format**: `(opcode, arg1, arg2, result)`
- **4 Optimization Passes**:
  1. **Constant Folding**: Evaluates compile-time literals (`3 + 4` $\to$ `7`).
  2. **Algebraic Simplification**: Identity simplification (`x * 1` $\to$ `x`, `x + 0` $\to$ `x`, `x * 0` $\to$ `0`).
  3. **Copy Propagation**: Replaces redundant intermediate temporary copies (`t1 = x; t2 = t1 + y` $\to$ `t2 = x + y`).
  4. **Dead Code Elimination (DCE)**: Eliminates unread temporaries and unreachable code blocks.
- **UI Exposure**: Side-by-side comparison of unoptimized vs optimized TAC with instruction reduction metrics.

### 4. Enhanced Static Semantic Analyzer
- **Concept**: Static analysis before code generation or interpretation.
- **7 Static Errors**:
  - `ERR_UNDECLARED_VARIABLE`: Variable referenced prior to declaration.
  - `ERR_TYPE_MISMATCH`: Incompatible types in arithmetic, comparison, or logical expressions.
  - `ERR_DUPLICATE_FUNCTION`: Redeclaration of a function identifier in the same scope.
  - `ERR_UNDEFINED_FUNCTION`: Invocation of an unmapped function name.
  - `ERR_ARG_COUNT_MISMATCH`: Argument count differs from function formal parameter list.
  - `ERR_RETURN_OUTSIDE_FUNCTION`: `RETURN` statement encountered outside function body.
  - `ERR_BREAK_OUTSIDE_LOOP`: Loop control statements placed outside `WHILE` boundaries.
- **4 Static Warnings**:
  - `WARN_UNUSED_VARIABLE`: Variable declared and assigned but never read.
  - `WARN_SHADOWED_VARIABLE`: Local variable shadows an identifier in an enclosing outer scope.
  - `WARN_UNREACHABLE_CODE`: Code following a `RETURN` statement within the same basic block.
  - `WARN_REASSIGN_CHANGES_TYPE`: Variable dynamically reassigned to a completely distinct type.

### 5. Time-Travel Step Debugger
- **Concept**: Omniscient runtime execution recording and state snapshotting.
- **State Capture**: At every step, the interpreter serializes:
  - Exact source line and column coordinates.
  - Snapshot of all active call stack frames and local/global variables.
  - Step action description (e.g., `ENTER_SCOPE`, `ASSIGN_VAR`, `RETURN_CALL`).
  - Terminal output state at that precise moment.
- **Controls**: Step Forward, Step Backward, Step Into, Step Over, Step Out, Jump to Start, Jump to End.

### 6. Dynamic Arrays, Modern Control Flow & 6 Core Built-ins
- **Data Types**: `int` (64-bit), `float` (double), `string`, `bool`, `array` (dynamic heterogeneity).
- **Control Flow**: `IF / ELSE / END`, `WHILE / END`, nested loops, and recursion.
- **6 Core Built-ins**:
  - `LEN(container)`: Returns element count of array or string length.
  - `TYPE(val)`: Returns type descriptor string (`"int"`, `"float"`, `"string"`, `"bool"`, `"array"`).
  - `STR(val)`: Explicit type-casting to string representation.
  - `INT(val)`: Explicit numeric conversion to integer.
  - `PUSH(arr, val)`: Dynamic element appending to array.
  - `POP(arr)`: Removes and returns the terminal element of an array.

### 7. Interactive Visual Graph Engines
- **Dynamic SVG AST Tree**:
  - Color-coded node hierarchies (`Program`, `FunctionDecl`, `Assign`, `BinaryExpr`, `ArrayLiteral`, etc.).
  - Interactive pan, zoom, click-to-inspect attributes, and collapsible subtrees.
- **Lexer State-Machine DFA**:
  - Graph visualization depicting the lexical scanner's states (`START`, `IN_IDENT`, `IN_INT`, `IN_FLOAT`, `IN_STR`, `IN_COMMENT`, `IN_OP`).
  - Highlights transitions taken during tokenization of the active source file.

---

## 📊 Before vs. After: MiniLang v1.0 vs MiniLang v2.0

| Feature Dimension | MiniLang v1.0 (Baseline) | MiniLang v2.0 (Current) | Academic Significance |
|:---|:---|:---|:---|
| **Macro Preprocessor** | None (Raw source only) | **Phase 0 with MNT, MDT, ALA** | Core System Programming curriculum requirement |
| **Execution Scope** | Single flat global scope | **Lexically scoped call stack & recursion** | Demonstrates runtime activation records |
| **Code Representation** | Direct AST tree-walk only | **Three-Address Code (TAC Quadruples)** | Machine-independent IR generation |
| **Optimization** | None | **4-Pass Optimizer (Fold, Algebra, Copy, DCE)** | Practical compiler optimization techniques |
| **Semantic Analysis** | Only undeclared variable check | **7 Static Errors + 4 Static Warnings** | Production-quality compiler diagnostics |
| **Debugging** | Batch console log only | **Time-Travel Step Debugger (Omniscient)** | Visual runtime state tracing |
| **Data Structures** | Scalars only (int, float, string) | **Arrays + 6 Built-in Functions** | Practical language utility |
| **Visualizations** | Textual JSON dump | **Interactive SVG AST Graph & Lexer DFA** | High-impact visual viva demonstration |
| **Unit Test Coverage** | 38 Tests | **60/60 Comprehensive C++ Tests** | Industrial software quality assurance |

---

## 🎓 Syllabus & Viva Mapping Guide

This project directly maps to standard university **System Programming** and **Compiler Design** syllabi:

| Syllabus Topic | Standard Reference (Donovan / Dhamdhere) | MiniLang v2.0 Implementation | Viva Talking Point |
|:---|:---|:---|:---|
| **Language Processors** | Unit 1: Compilers, Interpreters, Translators | Complete hybrid processing pipeline | "MiniLang produces TAC IR like a compiler, but executes via an instrumented runtime engine." |
| **Macro Processors** | Unit 2: One-pass & Two-pass Macro Processors | Phase 0 with MNT, MDT, ALA & `&n` positional parameters | "We implemented the standard two-pass macro processor data structures as defined by John Donovan." |
| **Lexical Analysis** | Unit 6: Regular Expressions & Finite Automata | Finite-state scanner with interactive SVG DFA | "The lexer is a deterministic finite automaton handling edge cases like floats and strings without lookahead backtracking." |
| **Parsing Techniques** | Unit 6: CFG, Top-Down vs Bottom-Up | Hand-written Recursive Descent Parser with Panic Mode | "We used an LL(1) grammar with precedence climbing to avoid left-recursion and support panic-mode recovery." |
| **Semantic Analysis** | Unit 6: Type Checking & Static Scoping | Multi-rule static pass producing 7 errors & 4 warnings | "We enforce compile-time type consistency and scope rules before any IR generation occurs." |
| **Intermediate Code** | Unit 4: Quadruples, Triples, Three-Address Code | Quadruple-based TAC linear representation | "Each TAC instruction models a 3-address record with explicit operator, two source operands, and one destination." |
| **Code Optimization** | Unit 4: Machine-Independent Optimization | Iterative 4-Pass Optimizer engine | "We demonstrate constant folding, algebraic simplification, copy propagation, and dead code elimination." |
| **Runtime Storage** | Unit 5: Activation Records & Call Stack | Dynamic `Frame` hierarchy with lexical parent links | "Activation records capture function environments dynamically on the call stack, guarding against stack overflows." |

---

## 💻 MiniLang Language Reference

### 1. Macro Definition & Invocation
```minilang
# Macro Definition
#MACRO SQUARE &x
SET result = &x * &x
#MEND

# Macro Invocation
SQUARE 5
PRINT result   # Outputs: 25
```

### 2. Recursive Function & Lexical Scoping
```minilang
DEF factorial(n)
  IF n <= 1
    RETURN 1
  END
  RETURN n * factorial(n - 1)
END

SET ans = factorial(5)
PRINT ans      # Outputs: 120
```

### 3. Arrays & Built-ins
```minilang
SET list = [10, 20, 30]
PUSH(list, 40)
PRINT LEN(list)       # Outputs: 4
SET last = POP(list)
PRINT last            # Outputs: 40
PRINT TYPE(list)      # Outputs: array
```

### 4. Control Flow & Loops
```minilang
SET count = 0
SET sum = 0
WHILE count < 5
  SET count = count + 1
  SET sum = sum + count
END
PRINT sum             # Outputs: 15
```

---

## 🚀 Getting Started

### Prerequisites
- **C++ Compiler**: GCC 6.3+ (MinGW-w64 on Windows), Clang 8+, or MSVC with C++17 support.
- **Node.js**: v18.0.0 or higher.
- **Package Manager**: npm v9.0.0+.

### 1. Build & Test the C++ Interpreter Core
```bash
cd interpreter

# Build the main executable and test binary (Windows)
build.bat

# Or compile manually using g++:
mkdir build
g++ -std=c++17 -O2 -c -I src src/*.cpp -o build/*.o
g++ build/*.o -o build/minilang.exe
g++ -std=c++17 -O2 -I src tests/test_main.cpp src/token.cpp src/lexer.cpp src/ast.cpp src/parser.cpp src/semantic.cpp src/interpreter.cpp src/macro.cpp src/ir.cpp src/json.cpp -o build/minilang_tests.exe

# Run the full 60-test verification suite:
.\build\minilang_tests.exe
```

### 2. Start the Backend API Server
```bash
cd backend
npm install
npm run dev
# API server starts on http://localhost:3001
```

### 3. Start the Frontend Visual Dashboard
```bash
cd frontend
npm install
npm run dev
# Visual Dashboard opens at http://localhost:5173
```

---

## 📂 Repository File Structure

```
System-Programming/
├── interpreter/                   # Zero-dependency C++17 core engine
│   ├── build.bat                  # Automated build and test script
│   ├── CMakeLists.txt             # Cross-platform CMake configuration
│   ├── src/
│   │   ├── token.h / .cpp         # Token definitions and keyword mapping
│   │   ├── lexer.h / .cpp         # Finite-state character scanner
│   │   ├── ast.h / .cpp           # AST node classes & JSON serialization
│   │   ├── parser.h / .cpp        # Recursive-descent LL(1) parser
│   │   ├── semantic.h / .cpp      # 7 Errors + 4 Warnings semantic pass
│   │   ├── macro.h / .cpp         # Phase 0 Macro Preprocessor (MNT/MDT/ALA)
│   │   ├── ir.h / .cpp            # TAC Quadruples generator & 4-pass optimizer
│   │   ├── interpreter.h / .cpp   # Scoped runtime & Time-Travel Debugger
│   │   ├── json.h / .cpp          # Lightweight JSON serializer
│   │   └── main.cpp               # CLI entrypoint: stdin -> JSON stdout
│   └── tests/
│       └── test_main.cpp          # 60/60 unit test suite
├── backend/                       # Node.js + Express + TypeScript API
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       └── index.ts               # Process-isolated C++ invocation bridge
├── frontend/                      # React 19 + TypeScript + Vite + Tailwind
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx                # Master IDE workbench layout
│       ├── components/
│       │   ├── ASTGraph.tsx       # Interactive SVG AST Visualizer
│       │   ├── LexerDFA.tsx       # Live Lexer Finite-State Automata Visualizer
│       │   ├── DebuggerBar.tsx    # Time-Travel Step Debugger Controls
│       │   ├── MacrosTab.tsx      # MNT, MDT, ALA Macro Table Inspector
│       │   ├── IRTab.tsx          # Raw TAC vs Optimized TAC Comparison
│       │   ├── SemanticTab.tsx    # Static Errors & Warnings Diagnostic View
│       │   ├── CallStackTab.tsx   # Dynamic Runtime Call Stack Frame Inspector
│       │   └── OutputPanel.tsx    # Real-time Program Output Console
│       ├── examples.ts            # Preloaded demonstration programs
│       └── types.ts               # End-to-end TypeScript interfaces
├── docs/
│   ├── ENDSEM_REPORT.docx         # Comprehensive 18-page formatted academic report
│   └── grammar.md                 # Complete EBNF context-free grammar specification
└── README.md                      # This project overview & presentation summary
```

---

## 📄 License & Attribution

This project is released under the **MIT License**. Developed as an academic capstone for **System Programming (SP)** and **Compiler Design** university coursework.
