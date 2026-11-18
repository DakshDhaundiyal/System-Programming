#include "semantic.h"
#include <memory>

SemanticAnalyzer::SemanticAnalyzer() : loopDepth_(0), inFunction_(false) {
    // Register core built-in functions: {minArgs, maxArgs}
    builtins_["LEN"]  = {1, 1};
    builtins_["TYPE"] = {1, 1};
    builtins_["STR"]  = {1, 1};
    builtins_["INT"]  = {1, 1};
    builtins_["PUSH"] = {2, 2};
    builtins_["POP"]  = {1, 1};
}

void SemanticAnalyzer::pushScope() {
    scopes_.push_back({});
}

void SemanticAnalyzer::popScopeAndCheckUnused(const std::string& scopeLabel) {
    if (scopes_.empty()) return;
    const auto& top = scopes_.back();
    for (auto it = top.begin(); it != top.end(); ++it) {
        const std::string& name = it->first;
        const VarDeclInfo& info = it->second;
        if (!info.used && !name.empty() && name[0] != '_') {
            warnings_.push_back({
                "unused_variable",
                "Variable '" + name + "' declared in " + scopeLabel + " is never used",
                info.line,
                info.col
            });
        }
    }
    scopes_.pop_back();
}

bool SemanticAnalyzer::isDeclared(const std::string& name) const {
    for (int i = (int)scopes_.size() - 1; i >= 0; i--) {
        if (scopes_[i].find(name) != scopes_[i].end()) return true;
    }
    return false;
}

void SemanticAnalyzer::markUsed(const std::string& name) {
    for (int i = (int)scopes_.size() - 1; i >= 0; i--) {
        auto it = scopes_[i].find(name);
        if (it != scopes_[i].end()) {
            it->second.used = true;
            return;
        }
    }
}

void SemanticAnalyzer::declareVar(const std::string& name, int line, int col, bool markAsUsed) {
    if (scopes_.empty()) pushScope();
    auto& top = scopes_.back();
    if (top.find(name) == top.end()) {
        top[name] = {line, col, markAsUsed};
    } else if (markAsUsed) {
        top[name].used = true;
    }
}

void SemanticAnalyzer::collectFunctions(const std::vector<ASTNodePtr>& stmts) {
    for (const auto& stmt : stmts) {
        if (!stmt) continue;
        if (stmt->nodeType == NodeType::FuncDef) {
            auto fn = std::dynamic_pointer_cast<FuncDefNode>(stmt);
            if (builtins_.count(fn->name) > 0) {
                errors_.push_back({
                    "redefined_builtin",
                    "Cannot redefine built-in function '" + fn->name + "'",
                    fn->line, fn->col
                });
            } else if (functions_.count(fn->name) > 0) {
                errors_.push_back({
                    "duplicate_function",
                    "Function '" + fn->name + "' is already defined",
                    fn->line, fn->col
                });
            } else {
                functions_[fn->name] = (int)fn->params.size();
            }
        }
    }
}

void SemanticAnalyzer::analyze(ASTNodePtr node) {
    if (!node) return;
    pushScope(); // global scope
    if (node->nodeType == NodeType::Program) {
        auto prog = std::dynamic_pointer_cast<ProgramNode>(node);
        collectFunctions(prog->statements);
        analyzeBlock(prog->statements);
    } else {
        analyzeStatement(node);
    }
    popScopeAndCheckUnused("global");
}

void SemanticAnalyzer::analyzeBlock(const std::vector<ASTNodePtr>& stmts) {
    bool terminated = false;
    bool warnedUnreachable = false;
    for (const auto& stmt : stmts) {
        if (!stmt) continue;
        if (terminated && !warnedUnreachable) {
            warnings_.push_back({
                "unreachable_code",
                "Unreachable code detected after control-flow transfer",
                stmt->line, stmt->col
            });
            warnedUnreachable = true;
        }
        analyzeStatement(stmt);
        if (stmt->nodeType == NodeType::Return ||
            stmt->nodeType == NodeType::Break ||
            stmt->nodeType == NodeType::Continue) {
            terminated = true;
        }
    }
}

void SemanticAnalyzer::analyzeStatement(ASTNodePtr node) {
    if (!node) return;

    switch (node->nodeType) {
        case NodeType::Assign: {
            auto assign = std::dynamic_pointer_cast<AssignNode>(node);
            analyzeExpression(assign->value);
            // If variable already exists in global/current scope, keep its usage tracking
            if (!scopes_.empty() && scopes_.back().find(assign->name) == scopes_.back().end()) {
                // Only mark global as already existing if we're in global scope
                declareVar(assign->name, assign->line, assign->col, false);
            }
            break;
        }
        case NodeType::IndexAssign: {
            auto ia = std::dynamic_pointer_cast<IndexAssignNode>(node);
            if (!isDeclared(ia->name)) {
                errors_.push_back({
                    "undeclared_variable",
                    "Variable '" + ia->name + "' used before declaration",
                    ia->line, ia->col
                });
            } else {
                markUsed(ia->name);
            }
            analyzeExpression(ia->index);
            analyzeExpression(ia->value);
            break;
        }
        case NodeType::Print: {
            auto print = std::dynamic_pointer_cast<PrintNode>(node);
            analyzeExpression(print->expression);
            break;
        }
        case NodeType::ExprStmt: {
            auto es = std::dynamic_pointer_cast<ExprStmtNode>(node);
            analyzeExpression(es->expression);
            break;
        }
        case NodeType::If: {
            auto ifNode = std::dynamic_pointer_cast<IfNode>(node);
            ValueType condType = analyzeExpression(ifNode->condition);
            if (condType != ValueType::None && condType != ValueType::Bool) {
                warnings_.push_back({
                    "static_type_warning",
                    "IF condition has static type '" + Value::makeInt(0).typeString().substr(0, 0) +
                    (condType == ValueType::Int ? "int" : condType == ValueType::Float ? "float" : condType == ValueType::String ? "string" : "array") +
                    "' instead of 'bool'",
                    ifNode->line, ifNode->col
                });
            }
            analyzeBlock(ifNode->thenBranch);
            for (const auto& eb : ifNode->elifBranches) {
                ValueType et = analyzeExpression(eb.condition);
                if (et != ValueType::None && et != ValueType::Bool) {
                    warnings_.push_back({
                        "static_type_warning",
                        "ELIF condition may not evaluate to a boolean",
                        eb.line, eb.col
                    });
                }
                analyzeBlock(eb.body);
            }
            analyzeBlock(ifNode->elseBranch);
            break;
        }
        case NodeType::While: {
            auto whileNode = std::dynamic_pointer_cast<WhileNode>(node);
            ValueType condType = analyzeExpression(whileNode->condition);
            if (condType != ValueType::None && condType != ValueType::Bool) {
                warnings_.push_back({
                    "static_type_warning",
                    "WHILE condition may not evaluate to a boolean",
                    whileNode->line, whileNode->col
                });
            }
            loopDepth_++;
            analyzeBlock(whileNode->body);
            loopDepth_--;
            break;
        }
        case NodeType::For: {
            auto forNode = std::dynamic_pointer_cast<ForNode>(node);
            analyzeExpression(forNode->startExpr);
            analyzeExpression(forNode->endExpr);
            if (forNode->stepExpr) analyzeExpression(forNode->stepExpr);
            declareVar(forNode->varName, forNode->line, forNode->col, true);
            loopDepth_++;
            analyzeBlock(forNode->body);
            loopDepth_--;
            break;
        }
        case NodeType::Break: {
            if (loopDepth_ <= 0) {
                errors_.push_back({
                    "break_outside_loop",
                    "BREAK statement used outside of a loop",
                    node->line, node->col
                });
            }
            break;
        }
        case NodeType::Continue: {
            if (loopDepth_ <= 0) {
                errors_.push_back({
                    "continue_outside_loop",
                    "CONTINUE statement used outside of a loop",
                    node->line, node->col
                });
            }
            break;
        }
        case NodeType::FuncDef: {
            auto fn = std::dynamic_pointer_cast<FuncDefNode>(node);
            pushScope();
            std::unordered_set<std::string> seenParams;
            for (const auto& p : fn->params) {
                if (seenParams.count(p) > 0) {
                    errors_.push_back({
                        "duplicate_parameter",
                        "Duplicate parameter '" + p + "' in function '" + fn->name + "'",
                        fn->line, fn->col
                    });
                } else {
                    seenParams.insert(p);
                    declareVar(p, fn->line, fn->col, true);
                }
            }
            bool prevInFunc = inFunction_;
            int prevLoopDepth = loopDepth_;
            inFunction_ = true;
            loopDepth_ = 0;
            analyzeBlock(fn->body);
            inFunction_ = prevInFunc;
            loopDepth_ = prevLoopDepth;
            popScopeAndCheckUnused("function '" + fn->name + "'");
            break;
        }
        case NodeType::Return: {
            auto ret = std::dynamic_pointer_cast<ReturnNode>(node);
            if (!inFunction_) {
                errors_.push_back({
                    "return_outside_function",
                    "RETURN statement used outside of a function",
                    ret->line, ret->col
                });
            }
            if (ret->expression) analyzeExpression(ret->expression);
            break;
        }
        default:
            break;
    }
}

ValueType SemanticAnalyzer::analyzeExpression(ASTNodePtr node) {
    if (!node) return ValueType::None;

    switch (node->nodeType) {
        case NodeType::Literal: {
            auto lit = std::dynamic_pointer_cast<LiteralNode>(node);
            return lit->value.type;
        }
        case NodeType::Variable: {
            auto var = std::dynamic_pointer_cast<VariableNode>(node);
            if (!isDeclared(var->name)) {
                errors_.push_back({
                    "undeclared_variable",
                    "Variable '" + var->name + "' used before declaration",
                    var->line,
                    var->col
                });
            } else {
                markUsed(var->name);
            }
            return ValueType::None; // dynamic typing
        }
        case NodeType::ArrayLiteral: {
            auto arr = std::dynamic_pointer_cast<ArrayLiteralNode>(node);
            for (const auto& el : arr->elements) analyzeExpression(el);
            return ValueType::Array;
        }
        case NodeType::IndexExpr: {
            auto idx = std::dynamic_pointer_cast<IndexExprNode>(node);
            analyzeExpression(idx->object);
            analyzeExpression(idx->index);
            return ValueType::None;
        }
        case NodeType::CallExpr: {
            auto call = std::dynamic_pointer_cast<CallExprNode>(node);
            for (const auto& arg : call->args) analyzeExpression(arg);

            auto bit = builtins_.find(call->callee);
            if (bit != builtins_.end()) {
                int argc = (int)call->args.size();
                if (argc < bit->second.first || argc > bit->second.second) {
                    errors_.push_back({
                        "arity_mismatch",
                        "Built-in '" + call->callee + "' expects " +
                        (bit->second.first == bit->second.second
                            ? std::to_string(bit->second.first)
                            : std::to_string(bit->second.first) + "-" + std::to_string(bit->second.second)) +
                        " argument(s), got " + std::to_string(argc),
                        call->line, call->col
                    });
                }
                if (call->callee == "LEN" || call->callee == "INT") return ValueType::Int;
                if (call->callee == "STR" || call->callee == "TYPE") return ValueType::String;
                return ValueType::None;
            }

            auto fit = functions_.find(call->callee);
            if (fit == functions_.end()) {
                errors_.push_back({
                    "undefined_function",
                    "Call to undefined function '" + call->callee + "'",
                    call->line, call->col
                });
            } else if ((int)call->args.size() != fit->second) {
                errors_.push_back({
                    "arity_mismatch",
                    "Function '" + call->callee + "' expects " + std::to_string(fit->second) +
                    " argument(s), got " + std::to_string(call->args.size()),
                    call->line, call->col
                });
            }
            return ValueType::None;
        }
        case NodeType::BinaryExpr: {
            auto bin = std::dynamic_pointer_cast<BinaryExprNode>(node);
            ValueType lt = analyzeExpression(bin->left);
            ValueType rt = analyzeExpression(bin->right);

            // Check constant division/modulo by zero (non-blocking warning so runtime error still triggers & tests pass)
            if ((bin->op == "/" || bin->op == "%") && bin->right && bin->right->nodeType == NodeType::Literal) {
                auto rlit = std::dynamic_pointer_cast<LiteralNode>(bin->right);
                if ((rlit->value.type == ValueType::Int && rlit->value.intVal == 0) ||
                    (rlit->value.type == ValueType::Float && rlit->value.floatVal == 0.0)) {
                    warnings_.push_back({
                        "constant_div_by_zero",
                        "Possible division/modulo by zero constant",
                        bin->line, bin->col
                    });
                }
            }

            // Static type hint warnings for incompatible literal combinations
            if (bin->op == "-" || bin->op == "*" || bin->op == "/" || bin->op == "%") {
                if (lt == ValueType::String || rt == ValueType::String ||
                    lt == ValueType::Bool || rt == ValueType::Bool) {
                    warnings_.push_back({
                        "static_type_warning",
                        "Arithmetic operator '" + bin->op + "' applied to non-numeric operand",
                        bin->line, bin->col
                    });
                }
                if (lt == ValueType::Int && rt == ValueType::Int) return ValueType::Int;
                if ((lt == ValueType::Int || lt == ValueType::Float) && (rt == ValueType::Int || rt == ValueType::Float)) return ValueType::Float;
                return ValueType::None;
            }
            if (bin->op == "+") {
                if (lt == ValueType::String && rt == ValueType::String) return ValueType::String;
                if (lt == ValueType::Int && rt == ValueType::Int) return ValueType::Int;
                if ((lt == ValueType::Int || lt == ValueType::Float) && (rt == ValueType::Int || rt == ValueType::Float)) return ValueType::Float;
                if ((lt == ValueType::String && rt != ValueType::None && rt != ValueType::String) ||
                    (rt == ValueType::String && lt != ValueType::None && lt != ValueType::String)) {
                    warnings_.push_back({
                        "static_type_warning",
                        "Cannot add string and non-string without STR()",
                        bin->line, bin->col
                    });
                }
                return ValueType::None;
            }
            if (bin->op == ">" || bin->op == "<" || bin->op == ">=" || bin->op == "<=" ||
                bin->op == "==" || bin->op == "!=" || bin->op == "AND" || bin->op == "OR") {
                return ValueType::Bool;
            }
            return ValueType::None;
        }
        case NodeType::UnaryExpr: {
            auto un = std::dynamic_pointer_cast<UnaryExprNode>(node);
            ValueType ot = analyzeExpression(un->operand);
            if (un->op == "NOT") return ValueType::Bool;
            if (un->op == "-") {
                if (ot == ValueType::String || ot == ValueType::Bool) {
                    warnings_.push_back({
                        "static_type_warning",
                        "Unary '-' applied to non-numeric operand",
                        un->line, un->col
                    });
                }
                return ot;
            }
            return ValueType::None;
        }
        default:
            return ValueType::None;
    }
}
