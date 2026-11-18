#pragma once
#include "ast.h"
#include <string>
#include <vector>

struct TACInstr {
    int id;
    std::string op;
    std::string arg1;
    std::string arg2;
    std::string result;
    std::string text;
    int line;
};

struct OptimizationLog {
    std::string pass;
    std::string description;
    std::string before;
    std::string after;
};

class IRGenerator {
public:
    IRGenerator();

    void generate(ASTNodePtr root);
    void optimize();

    const std::vector<TACInstr>& getUnoptimized() const { return unoptimized_; }
    const std::vector<TACInstr>& getOptimized() const { return optimized_; }
    const std::vector<OptimizationLog>& getOptimizationLogs() const { return optLogs_; }
    double getReductionPercent() const;

private:
    std::vector<TACInstr> unoptimized_;
    std::vector<TACInstr> optimized_;
    std::vector<OptimizationLog> optLogs_;
    int tempCounter_;
    int labelCounter_;

    // Stack of loop labels for BREAK / CONTINUE: {continueLabel, breakLabel}
    std::vector<std::pair<std::string, std::string>> loopLabels_;

    std::string newTemp();
    std::string newLabel();
    void emit(const std::string& op, const std::string& arg1, const std::string& arg2,
              const std::string& result, const std::string& text, int line);
    static std::string formatInstr(const TACInstr& ins);

    void genStatement(ASTNodePtr node);
    std::string genExpression(ASTNodePtr node);

    static bool isIntLiteral(const std::string& s, int64_t& out);
    static bool isFloatLiteral(const std::string& s, double& out);
    static bool isBoolLiteral(const std::string& s, bool& out);
    static bool isTempVar(const std::string& s);
};
