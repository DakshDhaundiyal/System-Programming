#include "ir.h"
#include <sstream>
#include <unordered_map>
#include <unordered_set>
#include <cmath>

IRGenerator::IRGenerator() : tempCounter_(0), labelCounter_(0) {}

std::string IRGenerator::newTemp() {
    return "t" + std::to_string(tempCounter_++);
}

std::string IRGenerator::newLabel() {
    return "L" + std::to_string(labelCounter_++);
}

void IRGenerator::emit(const std::string& op, const std::string& arg1, const std::string& arg2,
                       const std::string& result, const std::string& text, int line) {
    TACInstr ins;
    ins.id = (int)unoptimized_.size();
    ins.op = op;
    ins.arg1 = arg1;
    ins.arg2 = arg2;
    ins.result = result;
    ins.text = text;
    ins.line = line;
    unoptimized_.push_back(ins);
}

std::string IRGenerator::formatInstr(const TACInstr& ins) {
    if (ins.op == "LABEL") return ins.result + ":";
    if (ins.op == "GOTO") return "GOTO " + ins.result;
    if (ins.op == "IF_FALSE") return "IF_FALSE " + ins.arg1 + " GOTO " + ins.result;
    if (ins.op == "ASSIGN") return ins.result + " = " + ins.arg1;
    if (ins.op == "PRINT") return "PRINT " + ins.arg1;
    if (ins.op == "FUNC_BEGIN") return "FUNC_BEGIN " + ins.result;
    if (ins.op == "FUNC_END") return "FUNC_END " + ins.result;
    if (ins.op == "PARAM") return "PARAM " + ins.arg1;
    if (ins.op == "CALL") return ins.result + " = CALL " + ins.arg1 + ", " + ins.arg2;
    if (ins.op == "RETURN") return ins.arg1.empty() ? "RETURN" : "RETURN " + ins.arg1;
    if (ins.op == "ARRAY_NEW") return ins.result + " = ARRAY_NEW " + ins.arg1;
    if (ins.op == "INDEX_GET") return ins.result + " = " + ins.arg1 + "[" + ins.arg2 + "]";
    if (ins.op == "INDEX_SET") return ins.result + "[" + ins.arg1 + "] = " + ins.arg2;
    if (ins.op == "NEG") return ins.result + " = -" + ins.arg1;
    if (ins.op == "NOT") return ins.result + " = NOT " + ins.arg1;
    return ins.result + " = " + ins.arg1 + " " + ins.op + " " + ins.arg2;
}

void IRGenerator::generate(ASTNodePtr root) {
    if (!root) return;
    if (root->nodeType == NodeType::Program) {
        auto prog = std::dynamic_pointer_cast<ProgramNode>(root);
        for (const auto& stmt : prog->statements) {
            genStatement(stmt);
        }
    } else {
        genStatement(root);
    }
}

void IRGenerator::genStatement(ASTNodePtr node) {
    if (!node) return;

    switch (node->nodeType) {
        case NodeType::Assign: {
            auto a = std::dynamic_pointer_cast<AssignNode>(node);
            std::string val = genExpression(a->value);
            emit("ASSIGN", val, "", a->name, a->name + " = " + val, a->line);
            break;
        }
        case NodeType::IndexAssign: {
            auto ia = std::dynamic_pointer_cast<IndexAssignNode>(node);
            std::string idx = genExpression(ia->index);
            std::string val = genExpression(ia->value);
            emit("INDEX_SET", idx, val, ia->name, ia->name + "[" + idx + "] = " + val, ia->line);
            break;
        }
        case NodeType::Print: {
            auto p = std::dynamic_pointer_cast<PrintNode>(node);
            std::string val = genExpression(p->expression);
            emit("PRINT", val, "", "", "PRINT " + val, p->line);
            break;
        }
        case NodeType::ExprStmt: {
            auto es = std::dynamic_pointer_cast<ExprStmtNode>(node);
            genExpression(es->expression);
            break;
        }
        case NodeType::If: {
            auto ifn = std::dynamic_pointer_cast<IfNode>(node);
            std::string endLabel = newLabel();
            std::string nextLabel = newLabel();

            std::string cond = genExpression(ifn->condition);
            emit("IF_FALSE", cond, "", nextLabel, "IF_FALSE " + cond + " GOTO " + nextLabel, ifn->line);
            for (const auto& s : ifn->thenBranch) genStatement(s);
            emit("GOTO", "", "", endLabel, "GOTO " + endLabel, ifn->line);
            emit("LABEL", "", "", nextLabel, nextLabel + ":", ifn->line);

            for (const auto& eb : ifn->elifBranches) {
                std::string afterElif = newLabel();
                std::string econd = genExpression(eb.condition);
                emit("IF_FALSE", econd, "", afterElif, "IF_FALSE " + econd + " GOTO " + afterElif, eb.line);
                for (const auto& s : eb.body) genStatement(s);
                emit("GOTO", "", "", endLabel, "GOTO " + endLabel, eb.line);
                emit("LABEL", "", "", afterElif, afterElif + ":", eb.line);
            }

            for (const auto& s : ifn->elseBranch) genStatement(s);
            emit("LABEL", "", "", endLabel, endLabel + ":", ifn->line);
            break;
        }
        case NodeType::While: {
            auto wn = std::dynamic_pointer_cast<WhileNode>(node);
            std::string startLabel = newLabel();
            std::string endLabel = newLabel();
            emit("LABEL", "", "", startLabel, startLabel + ":", wn->line);
            std::string cond = genExpression(wn->condition);
            emit("IF_FALSE", cond, "", endLabel, "IF_FALSE " + cond + " GOTO " + endLabel, wn->line);

            loopLabels_.push_back({startLabel, endLabel});
            for (const auto& s : wn->body) genStatement(s);
            loopLabels_.pop_back();

            emit("GOTO", "", "", startLabel, "GOTO " + startLabel, wn->line);
            emit("LABEL", "", "", endLabel, endLabel + ":", wn->line);
            break;
        }
        case NodeType::For: {
            auto fn = std::dynamic_pointer_cast<ForNode>(node);
            std::string startVal = genExpression(fn->startExpr);
            std::string endVal = genExpression(fn->endExpr);
            std::string stepVal = fn->stepExpr ? genExpression(fn->stepExpr) : "1";

            emit("ASSIGN", startVal, "", fn->varName, fn->varName + " = " + startVal, fn->line);

            std::string condLabel = newLabel();
            std::string stepLabel = newLabel();
            std::string endLabel = newLabel();

            emit("LABEL", "", "", condLabel, condLabel + ":", fn->line);
            std::string cmpTemp = newTemp();
            emit("<=", fn->varName, endVal, cmpTemp, cmpTemp + " = " + fn->varName + " <= " + endVal, fn->line);
            emit("IF_FALSE", cmpTemp, "", endLabel, "IF_FALSE " + cmpTemp + " GOTO " + endLabel, fn->line);

            loopLabels_.push_back({stepLabel, endLabel});
            for (const auto& s : fn->body) genStatement(s);
            loopLabels_.pop_back();

            emit("LABEL", "", "", stepLabel, stepLabel + ":", fn->line);
            std::string incTemp = newTemp();
            emit("+", fn->varName, stepVal, incTemp, incTemp + " = " + fn->varName + " + " + stepVal, fn->line);
            emit("ASSIGN", incTemp, "", fn->varName, fn->varName + " = " + incTemp, fn->line);
            emit("GOTO", "", "", condLabel, "GOTO " + condLabel, fn->line);
            emit("LABEL", "", "", endLabel, endLabel + ":", fn->line);
            break;
        }
        case NodeType::Break: {
            if (!loopLabels_.empty()) {
                std::string lbl = loopLabels_.back().second;
                emit("GOTO", "", "", lbl, "GOTO " + lbl, node->line);
            }
            break;
        }
        case NodeType::Continue: {
            if (!loopLabels_.empty()) {
                std::string lbl = loopLabels_.back().first;
                emit("GOTO", "", "", lbl, "GOTO " + lbl, node->line);
            }
            break;
        }
        case NodeType::FuncDef: {
            auto fn = std::dynamic_pointer_cast<FuncDefNode>(node);
            std::string skipLabel = newLabel();
            emit("GOTO", "", "", skipLabel, "GOTO " + skipLabel, fn->line);
            emit("FUNC_BEGIN", "", "", fn->name, "FUNC_BEGIN " + fn->name, fn->line);
            for (const auto& s : fn->body) genStatement(s);
            emit("FUNC_END", "", "", fn->name, "FUNC_END " + fn->name, fn->line);
            emit("LABEL", "", "", skipLabel, skipLabel + ":", fn->line);
            break;
        }
        case NodeType::Return: {
            auto ret = std::dynamic_pointer_cast<ReturnNode>(node);
            if (ret->expression) {
                std::string val = genExpression(ret->expression);
                emit("RETURN", val, "", "", "RETURN " + val, ret->line);
            } else {
                emit("RETURN", "", "", "", "RETURN", ret->line);
            }
            break;
        }
        default:
            break;
    }
}

std::string IRGenerator::genExpression(ASTNodePtr node) {
    if (!node) return "none";

    switch (node->nodeType) {
        case NodeType::Literal: {
            auto lit = std::dynamic_pointer_cast<LiteralNode>(node);
            if (lit->value.type == ValueType::String) return "\"" + lit->value.strVal + "\"";
            if (lit->value.type == ValueType::Bool) return lit->value.boolVal ? "TRUE" : "FALSE";
            return lit->value.toString();
        }
        case NodeType::Variable: {
            auto var = std::dynamic_pointer_cast<VariableNode>(node);
            return var->name;
        }
        case NodeType::BinaryExpr: {
            auto bin = std::dynamic_pointer_cast<BinaryExprNode>(node);
            std::string l = genExpression(bin->left);
            std::string r = genExpression(bin->right);
            std::string t = newTemp();
            emit(bin->op, l, r, t, t + " = " + l + " " + bin->op + " " + r, bin->line);
            return t;
        }
        case NodeType::UnaryExpr: {
            auto un = std::dynamic_pointer_cast<UnaryExprNode>(node);
            std::string o = genExpression(un->operand);
            std::string t = newTemp();
            std::string opName = (un->op == "-") ? "NEG" : un->op;
            emit(opName, o, "", t, (opName == "NEG" ? t + " = -" + o : t + " = NOT " + o), un->line);
            return t;
        }
        case NodeType::CallExpr: {
            auto call = std::dynamic_pointer_cast<CallExprNode>(node);
            std::vector<std::string> argVals;
            for (const auto& a : call->args) {
                argVals.push_back(genExpression(a));
            }
            for (const auto& av : argVals) {
                emit("PARAM", av, "", "", "PARAM " + av, call->line);
            }
            std::string t = newTemp();
            emit("CALL", call->callee, std::to_string(argVals.size()), t,
                 t + " = CALL " + call->callee + ", " + std::to_string(argVals.size()), call->line);
            return t;
        }
        case NodeType::ArrayLiteral: {
            auto arr = std::dynamic_pointer_cast<ArrayLiteralNode>(node);
            std::string t = newTemp();
            emit("ARRAY_NEW", std::to_string(arr->elements.size()), "", t,
                 t + " = ARRAY_NEW " + std::to_string(arr->elements.size()), arr->line);
            for (size_t i = 0; i < arr->elements.size(); i++) {
                std::string ev = genExpression(arr->elements[i]);
                emit("INDEX_SET", std::to_string(i), ev, t, t + "[" + std::to_string(i) + "] = " + ev, arr->line);
            }
            return t;
        }
        case NodeType::IndexExpr: {
            auto idx = std::dynamic_pointer_cast<IndexExprNode>(node);
            std::string obj = genExpression(idx->object);
            std::string i = genExpression(idx->index);
            std::string t = newTemp();
            emit("INDEX_GET", obj, i, t, t + " = " + obj + "[" + i + "]", idx->line);
            return t;
        }
        default:
            return "none";
    }
}

bool IRGenerator::isIntLiteral(const std::string& s, int64_t& out) {
    if (s.empty()) return false;
    size_t i = 0;
    if (s[0] == '-') {
        if (s.size() == 1) return false;
        i = 1;
    }
    for (; i < s.size(); i++) {
        if (!std::isdigit(static_cast<unsigned char>(s[i]))) return false;
    }
    try {
        out = std::stoll(s);
        return true;
    } catch (...) {
        return false;
    }
}

bool IRGenerator::isFloatLiteral(const std::string& s, double& out) {
    if (s.empty() || s.find('.') == std::string::npos) return false;
    size_t i = 0;
    if (s[0] == '-') i = 1;
    bool seenDot = false;
    for (; i < s.size(); i++) {
        if (s[i] == '.') {
            if (seenDot) return false;
            seenDot = true;
        } else if (!std::isdigit(static_cast<unsigned char>(s[i]))) {
            return false;
        }
    }
    try {
        out = std::stod(s);
        return true;
    } catch (...) {
        return false;
    }
}

bool IRGenerator::isBoolLiteral(const std::string& s, bool& out) {
    if (s == "TRUE") { out = true; return true; }
    if (s == "FALSE") { out = false; return true; }
    return false;
}

bool IRGenerator::isTempVar(const std::string& s) {
    if (s.size() < 2 || s[0] != 't') return false;
    for (size_t i = 1; i < s.size(); i++) {
        if (!std::isdigit(static_cast<unsigned char>(s[i]))) return false;
    }
    return true;
}

void IRGenerator::optimize() {
    optimized_ = unoptimized_;
    optLogs_.clear();

    // Run up to 3 iterations of optimization passes until fixed point
    for (int iter = 0; iter < 3; iter++) {
        bool changed = false;

        // Pass 1: Constant Folding & Algebraic Simplification
        for (size_t i = 0; i < optimized_.size(); i++) {
            TACInstr& ins = optimized_[i];
            std::string before = ins.text;

            int64_t li = 0, ri = 0;
            double lf = 0.0, rf = 0.0;
            bool lb = false, rb = false;

            // Integer constant folding
            if (isIntLiteral(ins.arg1, li) && isIntLiteral(ins.arg2, ri)) {
                bool folded = false;
                std::string foldedVal;
                if (ins.op == "+") { foldedVal = std::to_string(li + ri); folded = true; }
                else if (ins.op == "-") { foldedVal = std::to_string(li - ri); folded = true; }
                else if (ins.op == "*") { foldedVal = std::to_string(li * ri); folded = true; }
                else if (ins.op == "/" && ri != 0) { foldedVal = std::to_string(li / ri); folded = true; }
                else if (ins.op == "%" && ri != 0) { foldedVal = std::to_string(li % ri); folded = true; }
                else if (ins.op == ">") { foldedVal = (li > ri) ? "TRUE" : "FALSE"; folded = true; }
                else if (ins.op == "<") { foldedVal = (li < ri) ? "TRUE" : "FALSE"; folded = true; }
                else if (ins.op == ">=") { foldedVal = (li >= ri) ? "TRUE" : "FALSE"; folded = true; }
                else if (ins.op == "<=") { foldedVal = (li <= ri) ? "TRUE" : "FALSE"; folded = true; }
                else if (ins.op == "==") { foldedVal = (li == ri) ? "TRUE" : "FALSE"; folded = true; }
                else if (ins.op == "!=") { foldedVal = (li != ri) ? "TRUE" : "FALSE"; folded = true; }

                if (folded) {
                    ins.op = "ASSIGN";
                    ins.arg1 = foldedVal;
                    ins.arg2 = "";
                    ins.text = formatInstr(ins);
                    optLogs_.push_back({"Constant Folding", "Evaluated constant expression at compile time", before, ins.text});
                    changed = true;
                    continue;
                }
            }

            // Float constant folding
            bool lIsNum = isFloatLiteral(ins.arg1, lf) || (isIntLiteral(ins.arg1, li) && ((lf = (double)li), true));
            bool rIsNum = isFloatLiteral(ins.arg2, rf) || (isIntLiteral(ins.arg2, ri) && ((rf = (double)ri), true));
            if (lIsNum && rIsNum && (ins.arg1.find('.') != std::string::npos || ins.arg2.find('.') != std::string::npos)) {
                bool folded = false;
                double res = 0.0;
                if (ins.op == "+") { res = lf + rf; folded = true; }
                else if (ins.op == "-") { res = lf - rf; folded = true; }
                else if (ins.op == "*") { res = lf * rf; folded = true; }
                else if (ins.op == "/" && rf != 0.0) { res = lf / rf; folded = true; }
                if (folded) {
                    std::ostringstream oss;
                    oss << res;
                    std::string s = oss.str();
                    if (s.find('.') == std::string::npos) s += ".0";
                    ins.op = "ASSIGN";
                    ins.arg1 = s;
                    ins.arg2 = "";
                    ins.text = formatInstr(ins);
                    optLogs_.push_back({"Constant Folding", "Evaluated floating-point constants", before, ins.text});
                    changed = true;
                    continue;
                }
            }

            // Boolean constant folding
            if (ins.op == "NOT" && isBoolLiteral(ins.arg1, lb)) {
                ins.op = "ASSIGN";
                ins.arg1 = lb ? "FALSE" : "TRUE";
                ins.arg2 = "";
                ins.text = formatInstr(ins);
                optLogs_.push_back({"Constant Folding", "Folded boolean NOT", before, ins.text});
                changed = true;
                continue;
            }
            if ((ins.op == "AND" || ins.op == "OR") && isBoolLiteral(ins.arg1, lb) && isBoolLiteral(ins.arg2, rb)) {
                bool res = (ins.op == "AND") ? (lb && rb) : (lb || rb);
                ins.op = "ASSIGN";
                ins.arg1 = res ? "TRUE" : "FALSE";
                ins.arg2 = "";
                ins.text = formatInstr(ins);
                optLogs_.push_back({"Constant Folding", "Folded boolean " + ins.op, before, ins.text});
                changed = true;
                continue;
            }
            if (ins.op == "NEG" && isIntLiteral(ins.arg1, li)) {
                ins.op = "ASSIGN";
                ins.arg1 = std::to_string(-li);
                ins.arg2 = "";
                ins.text = formatInstr(ins);
                optLogs_.push_back({"Constant Folding", "Folded unary negation", before, ins.text});
                changed = true;
                continue;
            }

            // Algebraic simplifications
            if (ins.op == "+" && ins.arg2 == "0") {
                ins.op = "ASSIGN"; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated + 0 identity", before, ins.text});
                changed = true;
            } else if (ins.op == "+" && ins.arg1 == "0") {
                ins.op = "ASSIGN"; ins.arg1 = ins.arg2; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated 0 + x identity", before, ins.text});
                changed = true;
            } else if (ins.op == "-" && ins.arg2 == "0") {
                ins.op = "ASSIGN"; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated - 0 identity", before, ins.text});
                changed = true;
            } else if (ins.op == "*" && ins.arg2 == "1") {
                ins.op = "ASSIGN"; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated * 1 identity", before, ins.text});
                changed = true;
            } else if (ins.op == "*" && ins.arg1 == "1") {
                ins.op = "ASSIGN"; ins.arg1 = ins.arg2; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated 1 * x identity", before, ins.text});
                changed = true;
            } else if (ins.op == "*" && (ins.arg1 == "0" || ins.arg2 == "0")) {
                ins.op = "ASSIGN"; ins.arg1 = "0"; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Simplified multiplication by 0", before, ins.text});
                changed = true;
            } else if (ins.op == "/" && ins.arg2 == "1") {
                ins.op = "ASSIGN"; ins.arg2 = ""; ins.text = formatInstr(ins);
                optLogs_.push_back({"Algebraic Simplification", "Eliminated / 1 identity", before, ins.text});
                changed = true;
            }
        }

        // Pass 2: Copy Propagation within basic blocks
        std::unordered_map<std::string, std::string> copies; // temp -> replacement
        for (size_t i = 0; i < optimized_.size(); i++) {
            TACInstr& ins = optimized_[i];
            if (ins.op == "LABEL" || ins.op == "GOTO" || ins.op == "IF_FALSE" ||
                ins.op == "FUNC_BEGIN" || ins.op == "FUNC_END" || ins.op == "CALL") {
                // Propagate into IF_FALSE condition before clearing
                if (ins.op == "IF_FALSE" && copies.count(ins.arg1)) {
                    std::string before = ins.text;
                    ins.arg1 = copies[ins.arg1];
                    ins.text = formatInstr(ins);
                    optLogs_.push_back({"Copy Propagation", "Propagated temporary into branch", before, ins.text});
                    changed = true;
                }
                copies.clear();
                continue;
            }

            std::string before = ins.text;
            bool subbed = false;
            if (!ins.arg1.empty() && copies.count(ins.arg1)) {
                ins.arg1 = copies[ins.arg1];
                subbed = true;
            }
            if (!ins.arg2.empty() && copies.count(ins.arg2) && ins.op != "CALL") {
                ins.arg2 = copies[ins.arg2];
                subbed = true;
            }
            if (subbed) {
                ins.text = formatInstr(ins);
                optLogs_.push_back({"Copy Propagation", "Replaced temporary copy with source value", before, ins.text});
                changed = true;
            }

            // Invalidate any copy that depends on ins.result
            if (!ins.result.empty()) {
                for (auto it = copies.begin(); it != copies.end(); ) {
                    if (it->first == ins.result || it->second == ins.result) {
                        it = copies.erase(it);
                    } else {
                        ++it;
                    }
                }
            }

            // Record new copy if assigning to a temporary
            if (ins.op == "ASSIGN" && isTempVar(ins.result)) {
                copies[ins.result] = ins.arg1;
            }
        }

        // Pass 3: Dead Temporary Elimination
        std::unordered_set<std::string> usedVars;
        for (const auto& ins : optimized_) {
            if (!ins.arg1.empty()) usedVars.insert(ins.arg1);
            if (!ins.arg2.empty()) usedVars.insert(ins.arg2);
            if (ins.op == "INDEX_SET" && !ins.result.empty()) usedVars.insert(ins.result);
        }

        std::vector<TACInstr> cleaned;
        for (const auto& ins : optimized_) {
            if (isTempVar(ins.result) && ins.op != "CALL" && ins.op != "ARRAY_NEW" &&
                ins.op != "INDEX_SET" && usedVars.find(ins.result) == usedVars.end()) {
                optLogs_.push_back({"Dead Code Elimination", "Removed unused temporary '" + ins.result + "'", ins.text, "(removed)"});
                changed = true;
                continue;
            }
            cleaned.push_back(ins);
        }
        optimized_ = cleaned;

        if (!changed) break;
    }

    // Re-number IDs
    for (size_t i = 0; i < optimized_.size(); i++) {
        optimized_[i].id = (int)i;
    }
}

double IRGenerator::getReductionPercent() const {
    if (unoptimized_.empty()) return 0.0;
    double orig = (double)unoptimized_.size();
    double opt = (double)optimized_.size();
    double pct = ((orig - opt) / orig) * 100.0;
    return pct < 0.0 ? 0.0 : pct;
}
