#pragma once
#include "ast.h"
#include "json.h"
#include <vector>
#include <string>
#include <unordered_map>
#include <stdexcept>

struct SymbolEntry {
    std::string name;
    std::string type;
    std::string value;
    std::string scope;
};

struct RuntimeError {
    std::string type;
    std::string message;
    int line;
    int col;
};

struct TraceStep {
    int step;
    int line;
    std::string action;
    std::string detail;
    std::vector<std::string> callStack;
    std::vector<SymbolEntry> symbols;
    std::vector<std::string> output;
};

class InterpreterException : public std::runtime_error {
public:
    RuntimeError error;
    InterpreterException(const RuntimeError& err)
        : std::runtime_error(err.message), error(err) {}
};

class MiniLangInterpreter {
public:
    MiniLangInterpreter();

    void setTraceEnabled(bool enabled) { traceEnabled_ = enabled; }

    void execute(ASTNodePtr node);
    const std::vector<std::string>& getOutput() const { return output_; }
    std::vector<SymbolEntry> getSymbols() const;
    const std::vector<RuntimeError>& getErrors() const { return errors_; }
    const std::vector<TraceStep>& getTrace() const { return trace_; }
    bool isTraceTruncated() const { return traceTruncated_; }
    int getMaxCallDepth() const { return maxCallDepth_; }
    double getExecutionTimeMs() const { return executionTimeMs_; }
    bool hasErrors() const { return !errors_.empty(); }

private:
    struct ScopeFrame {
        std::string scopeName;
        std::unordered_map<std::string, Value> vars;
    };

    std::vector<ScopeFrame> scopes_;
    std::unordered_map<std::string, std::shared_ptr<FuncDefNode>> functions_;
    std::vector<std::string> output_;
    std::vector<RuntimeError> errors_;
    std::vector<TraceStep> trace_;
    bool traceEnabled_;
    bool traceTruncated_;
    int loopIterations_;
    int maxCallDepth_;
    double executionTimeMs_;

    static const int MAX_LOOP_ITERATIONS = 100000;
    static const int MAX_CALL_DEPTH = 1000;
    static const int MAX_TRACE_STEPS = 400;

    // Control flow signals
    struct BreakSignal {};
    struct ContinueSignal {};
    struct ReturnSignal { Value value; };

    void executeStatement(ASTNodePtr node);
    Value evaluateExpression(ASTNodePtr node);

    Value evalBinary(const std::string& op, const Value& left, const Value& right, int line, int col);
    Value evalUnary(const std::string& op, const Value& operand, int line, int col);
    Value evalCall(const std::string& callee, const std::vector<Value>& args, int line, int col);
    Value evalBuiltin(const std::string& name, const std::vector<Value>& args, int line, int col);

    Value* lookupVar(const std::string& name);
    void setVar(const std::string& name, const Value& val);
    void recordTrace(int line, const std::string& action, const std::string& detail);
    std::vector<std::string> getCallStackNames() const;

    [[noreturn]] void throwRuntime(const std::string& type, const std::string& message, int line, int col);
};
