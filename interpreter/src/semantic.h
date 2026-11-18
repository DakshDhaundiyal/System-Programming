#pragma once
#include "ast.h"
#include <vector>
#include <string>
#include <unordered_set>
#include <unordered_map>

struct SemanticError {
    std::string type;
    std::string message;
    int line;
    int col;
};

struct SemanticWarning {
    std::string type;
    std::string message;
    int line;
    int col;
};

struct VarDeclInfo {
    int line;
    int col;
    bool used;
};

class SemanticAnalyzer {
public:
    SemanticAnalyzer();

    void analyze(ASTNodePtr node);
    const std::vector<SemanticError>& getErrors() const { return errors_; }
    const std::vector<SemanticWarning>& getWarnings() const { return warnings_; }
    bool hasErrors() const { return !errors_.empty(); }
    bool hasWarnings() const { return !warnings_.empty(); }

private:
    std::vector<SemanticError> errors_;
    std::vector<SemanticWarning> warnings_;

    // Scope stack: index 0 is global, top is current function scope
    std::vector<std::unordered_map<std::string, VarDeclInfo>> scopes_;
    // Registered functions: name -> param count
    std::unordered_map<std::string, int> functions_;
    // Builtin functions: name -> {minArgs, maxArgs}
    std::unordered_map<std::string, std::pair<int, int>> builtins_;

    int loopDepth_;
    bool inFunction_;

    void pushScope();
    void popScopeAndCheckUnused(const std::string& scopeLabel);
    bool isDeclared(const std::string& name) const;
    void markUsed(const std::string& name);
    void declareVar(const std::string& name, int line, int col, bool markAsUsed = false);

    void collectFunctions(const std::vector<ASTNodePtr>& stmts);
    void analyzeBlock(const std::vector<ASTNodePtr>& stmts);
    void analyzeStatement(ASTNodePtr node);
    ValueType analyzeExpression(ASTNodePtr node);
};
