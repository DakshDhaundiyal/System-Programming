#include "macro.h"
#include "lexer.h"
#include "parser.h"
#include "semantic.h"
#include "ir.h"
#include "interpreter.h"
#include "json.h"
#include <iostream>
#include <sstream>
#include <string>
#include <chrono>

int main() {
    // Read all of stdin
    std::ostringstream ss;
    ss << std::cin.rdbuf();
    std::string rawSource = ss.str();

    auto startTime = std::chrono::steady_clock::now();

    std::string phMacro = "ok", phLexer = "skipped", phParser = "skipped",
                phSemantic = "skipped", phIR = "skipped", phRuntime = "skipped";
    std::vector<Token> tokens;
    ASTNodePtr ast = nullptr;
    std::vector<SymbolEntry> symbols;
    std::vector<std::string> output;
    std::vector<TraceStep> trace;
    bool traceTruncated = false;
    int maxCallDepth = 1;
    bool success = true;

    struct PhasedDiag {
        std::string phase;
        std::string type;
        std::string message;
        int line;
        int col;
    };
    std::vector<PhasedDiag> allErrors;
    std::vector<PhasedDiag> allWarnings;

    // --- PHASE 0: MACRO PREPROCESSOR ---
    MacroPreprocessor macro;
    std::string expandedSource = macro.process(rawSource);
    if (macro.hasErrors()) {
        phMacro = "error";
        success = false;
        for (const auto& e : macro.getErrors()) {
            allErrors.push_back({"macro", e.type, e.message, e.line, e.col});
        }
    }

    // --- PHASE 1: LEXER ---
    if (phMacro == "ok") {
        phLexer = "ok";
        Lexer lexer(expandedSource);
        tokens = lexer.tokenize();

        if (lexer.hasErrors()) {
            phLexer = "error";
            success = false;
            for (const auto& e : lexer.getErrors()) {
                allErrors.push_back({"lexer", e.type, e.message, e.line, e.col});
            }
        }
    }

    // --- PHASE 2: PARSER ---
    if (phLexer == "ok") {
        phParser = "ok";
        Parser parser(tokens);
        ast = parser.parse();
        if (parser.hasErrors()) {
            phParser = "error";
            success = false;
            for (const auto& e : parser.getErrors()) {
                allErrors.push_back({"parser", e.type, e.message, e.line, e.col});
            }
        }
    }

    // --- PHASE 3: SEMANTIC ANALYSIS ---
    if (phParser == "ok" && ast) {
        phSemantic = "ok";
        SemanticAnalyzer semantic;
        semantic.analyze(ast);
        for (const auto& w : semantic.getWarnings()) {
            allWarnings.push_back({"semantic", w.type, w.message, w.line, w.col});
        }
        if (semantic.hasErrors()) {
            phSemantic = "error";
            success = false;
            for (const auto& e : semantic.getErrors()) {
                allErrors.push_back({"semantic", e.type, e.message, e.line, e.col});
            }
        }
    }

    // --- PHASE 4: INTERMEDIATE CODE (TAC) & OPTIMIZER ---
    IRGenerator irGen;
    if (phSemantic == "ok" && ast) {
        phIR = "ok";
        irGen.generate(ast);
        irGen.optimize();
    }

    // --- PHASE 5: SCOPED AST INTERPRETER + EXECUTION TRACE ---
    if (phSemantic == "ok" && ast) {
        phRuntime = "ok";
        MiniLangInterpreter interp;
        interp.setTraceEnabled(true);
        interp.execute(ast);
        output = interp.getOutput();
        symbols = interp.getSymbols();
        trace = interp.getTrace();
        traceTruncated = interp.isTraceTruncated();
        maxCallDepth = interp.getMaxCallDepth();
        if (interp.hasErrors()) {
            phRuntime = "error";
            success = false;
            for (const auto& e : interp.getErrors()) {
                allErrors.push_back({"runtime", e.type, e.message, e.line, e.col});
            }
        }
    }

    auto endTime = std::chrono::steady_clock::now();
    double executionTimeMs = std::chrono::duration<double, std::milli>(endTime - startTime).count();

    // --- OUTPUT JSON ---
    std::cout << "{\n";
    std::cout << "  \"success\": " << (success ? "true" : "false") << ",\n";

    // Output
    std::cout << "  \"output\": [";
    for (size_t i = 0; i < output.size(); i++) {
        std::cout << jsonEscape(output[i]);
        if (i + 1 < output.size()) std::cout << ", ";
    }
    std::cout << "],\n";

    // Macro tables
    std::cout << "  \"macros\": {\n";
    std::cout << "    \"expandedSource\": " << jsonEscape(expandedSource) << ",\n";
    std::cout << "    \"expansionCount\": " << macro.getExpansionCount() << ",\n";
    std::cout << "    \"mnt\": [";
    for (size_t i = 0; i < macro.getMNT().size(); i++) {
        const auto& m = macro.getMNT()[i];
        std::cout << "{\"index\": " << m.index
                  << ", \"name\": " << jsonEscape(m.name)
                  << ", \"mdtIndex\": " << m.mdtIndex
                  << ", \"line\": " << m.line
                  << ", \"params\": [";
        for (size_t p = 0; p < m.params.size(); p++) {
            std::cout << jsonEscape(m.params[p]);
            if (p + 1 < m.params.size()) std::cout << ", ";
        }
        std::cout << "]}";
        if (i + 1 < macro.getMNT().size()) std::cout << ", ";
    }
    std::cout << "],\n";
    std::cout << "    \"mdt\": [";
    for (size_t i = 0; i < macro.getMDT().size(); i++) {
        const auto& d = macro.getMDT()[i];
        std::cout << "{\"index\": " << d.index << ", \"line\": " << jsonEscape(d.line) << "}";
        if (i + 1 < macro.getMDT().size()) std::cout << ", ";
    }
    std::cout << "],\n";
    std::cout << "    \"ala\": [";
    for (size_t i = 0; i < macro.getALA().size(); i++) {
        const auto& a = macro.getALA()[i];
        std::cout << "{\"macroName\": " << jsonEscape(a.macroName)
                  << ", \"line\": " << a.line
                  << ", \"mappings\": [";
        for (size_t k = 0; k < a.mappings.size(); k++) {
            const auto& mp = a.mappings[k];
            std::cout << "{\"index\": " << mp.index
                      << ", \"formal\": " << jsonEscape(mp.formal)
                      << ", \"actual\": " << jsonEscape(mp.actual) << "}";
            if (k + 1 < a.mappings.size()) std::cout << ", ";
        }
        std::cout << "]}";
        if (i + 1 < macro.getALA().size()) std::cout << ", ";
    }
    std::cout << "]\n  },\n";

    // Tokens
    std::cout << "  \"tokens\": [\n";
    for (size_t i = 0; i < tokens.size(); i++) {
        const auto& t = tokens[i];
        std::cout << "    {\"index\": " << t.index
                  << ", \"type\": " << jsonEscape(t.typeString())
                  << ", \"lexeme\": " << jsonEscape(t.lexeme)
                  << ", \"line\": " << t.line
                  << ", \"col\": " << t.col << "}";
        if (i + 1 < tokens.size()) std::cout << ",";
        std::cout << "\n";
    }
    std::cout << "  ],\n";

    // AST
    std::cout << "  \"ast\": ";
    if (ast) {
        std::cout << ast->toJSON(1);
    } else {
        std::cout << "null";
    }
    std::cout << ",\n";

    // IR / TAC
    std::cout << "  \"ir\": {\n";
    std::cout << "    \"reductionPercent\": " << irGen.getReductionPercent() << ",\n";
    std::cout << "    \"unoptimized\": [";
    for (size_t i = 0; i < irGen.getUnoptimized().size(); i++) {
        const auto& ins = irGen.getUnoptimized()[i];
        std::cout << "{\"id\": " << ins.id
                  << ", \"op\": " << jsonEscape(ins.op)
                  << ", \"arg1\": " << jsonEscape(ins.arg1)
                  << ", \"arg2\": " << jsonEscape(ins.arg2)
                  << ", \"result\": " << jsonEscape(ins.result)
                  << ", \"text\": " << jsonEscape(ins.text)
                  << ", \"line\": " << ins.line << "}";
        if (i + 1 < irGen.getUnoptimized().size()) std::cout << ", ";
    }
    std::cout << "],\n";
    std::cout << "    \"optimized\": [";
    for (size_t i = 0; i < irGen.getOptimized().size(); i++) {
        const auto& ins = irGen.getOptimized()[i];
        std::cout << "{\"id\": " << ins.id
                  << ", \"op\": " << jsonEscape(ins.op)
                  << ", \"arg1\": " << jsonEscape(ins.arg1)
                  << ", \"arg2\": " << jsonEscape(ins.arg2)
                  << ", \"result\": " << jsonEscape(ins.result)
                  << ", \"text\": " << jsonEscape(ins.text)
                  << ", \"line\": " << ins.line << "}";
        if (i + 1 < irGen.getOptimized().size()) std::cout << ", ";
    }
    std::cout << "],\n";
    std::cout << "    \"optimizations\": [";
    for (size_t i = 0; i < irGen.getOptimizationLogs().size(); i++) {
        const auto& lg = irGen.getOptimizationLogs()[i];
        std::cout << "{\"pass\": " << jsonEscape(lg.pass)
                  << ", \"description\": " << jsonEscape(lg.description)
                  << ", \"before\": " << jsonEscape(lg.before)
                  << ", \"after\": " << jsonEscape(lg.after) << "}";
        if (i + 1 < irGen.getOptimizationLogs().size()) std::cout << ", ";
    }
    std::cout << "]\n  },\n";

    // Symbols
    std::cout << "  \"symbols\": [\n";
    for (size_t i = 0; i < symbols.size(); i++) {
        const auto& s = symbols[i];
        std::cout << "    {\"name\": " << jsonEscape(s.name)
                  << ", \"type\": " << jsonEscape(s.type)
                  << ", \"value\": " << jsonEscape(s.value)
                  << ", \"scope\": " << jsonEscape(s.scope) << "}";
        if (i + 1 < symbols.size()) std::cout << ",";
        std::cout << "\n";
    }
    std::cout << "  ],\n";

    // Execution Trace (Step-by-Step Debugger)
    std::cout << "  \"maxCallDepth\": " << maxCallDepth << ",\n";
    std::cout << "  \"traceTruncated\": " << (traceTruncated ? "true" : "false") << ",\n";
    std::cout << "  \"trace\": [";
    for (size_t i = 0; i < trace.size(); i++) {
        const auto& st = trace[i];
        std::cout << "{\"step\": " << st.step
                  << ", \"line\": " << st.line
                  << ", \"action\": " << jsonEscape(st.action)
                  << ", \"detail\": " << jsonEscape(st.detail)
                  << ", \"callStack\": [";
        for (size_t c = 0; c < st.callStack.size(); c++) {
            std::cout << jsonEscape(st.callStack[c]);
            if (c + 1 < st.callStack.size()) std::cout << ", ";
        }
        std::cout << "], \"symbols\": [";
        for (size_t k = 0; k < st.symbols.size(); k++) {
            const auto& sym = st.symbols[k];
            std::cout << "{\"name\": " << jsonEscape(sym.name)
                      << ", \"type\": " << jsonEscape(sym.type)
                      << ", \"value\": " << jsonEscape(sym.value)
                      << ", \"scope\": " << jsonEscape(sym.scope) << "}";
            if (k + 1 < st.symbols.size()) std::cout << ", ";
        }
        std::cout << "], \"output\": [";
        for (size_t o = 0; o < st.output.size(); o++) {
            std::cout << jsonEscape(st.output[o]);
            if (o + 1 < st.output.size()) std::cout << ", ";
        }
        std::cout << "]}";
        if (i + 1 < trace.size()) std::cout << ", ";
    }
    std::cout << "],\n";

    // Errors
    std::cout << "  \"errors\": [\n";
    for (size_t i = 0; i < allErrors.size(); i++) {
        const auto& e = allErrors[i];
        std::cout << "    {\"phase\": " << jsonEscape(e.phase)
                  << ", \"type\": " << jsonEscape(e.type)
                  << ", \"message\": " << jsonEscape(e.message)
                  << ", \"line\": " << e.line
                  << ", \"col\": " << e.col << "}";
        if (i + 1 < allErrors.size()) std::cout << ",";
        std::cout << "\n";
    }
    std::cout << "  ],\n";

    // Warnings
    std::cout << "  \"warnings\": [\n";
    for (size_t i = 0; i < allWarnings.size(); i++) {
        const auto& w = allWarnings[i];
        std::cout << "    {\"phase\": " << jsonEscape(w.phase)
                  << ", \"type\": " << jsonEscape(w.type)
                  << ", \"message\": " << jsonEscape(w.message)
                  << ", \"line\": " << w.line
                  << ", \"col\": " << w.col << "}";
        if (i + 1 < allWarnings.size()) std::cout << ",";
        std::cout << "\n";
    }
    std::cout << "  ],\n";

    // Phases
    std::cout << "  \"phases\": {"
              << "\"macro\": " << jsonEscape(phMacro) << ", "
              << "\"lexer\": " << jsonEscape(phLexer) << ", "
              << "\"parser\": " << jsonEscape(phParser) << ", "
              << "\"semantic\": " << jsonEscape(phSemantic) << ", "
              << "\"ir\": " << jsonEscape(phIR) << ", "
              << "\"runtime\": " << jsonEscape(phRuntime)
              << "},\n";

    // Execution time
    std::cout << "  \"executionTimeMs\": " << executionTimeMs << "\n";

    std::cout << "}\n";

    return 0;
}
