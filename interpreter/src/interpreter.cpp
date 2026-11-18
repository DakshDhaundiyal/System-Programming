#include "interpreter.h"
#include <cmath>
#include <sstream>
#include <algorithm>
#include <chrono>

MiniLangInterpreter::MiniLangInterpreter()
    : traceEnabled_(true), traceTruncated_(false),
      loopIterations_(0), maxCallDepth_(1), executionTimeMs_(0.0) {
    scopes_.push_back({"global", {}});
}

void MiniLangInterpreter::throwRuntime(const std::string& type, const std::string& message, int line, int col) {
    throw InterpreterException(RuntimeError{type, message, line, col});
}

Value* MiniLangInterpreter::lookupVar(const std::string& name) {
    // Search current local frame first, then global frame
    if (scopes_.size() > 1) {
        auto it = scopes_.back().vars.find(name);
        if (it != scopes_.back().vars.end()) return &it->second;
    }
    auto git = scopes_[0].vars.find(name);
    if (git != scopes_[0].vars.end()) return &git->second;
    return nullptr;
}

void MiniLangInterpreter::setVar(const std::string& name, const Value& val) {
    scopes_.back().vars[name] = val;
}

std::vector<std::string> MiniLangInterpreter::getCallStackNames() const {
    std::vector<std::string> names;
    for (const auto& f : scopes_) {
        names.push_back(f.scopeName);
    }
    return names;
}

void MiniLangInterpreter::recordTrace(int line, const std::string& action, const std::string& detail) {
    if (!traceEnabled_) return;
    if ((int)trace_.size() >= MAX_TRACE_STEPS) {
        traceTruncated_ = true;
        return;
    }
    TraceStep step;
    step.step = (int)trace_.size() + 1;
    step.line = line;
    step.action = action;
    step.detail = detail;
    step.callStack = getCallStackNames();
    step.symbols = getSymbols();
    step.output = output_;
    trace_.push_back(step);
}

void MiniLangInterpreter::execute(ASTNodePtr node) {
    auto t0 = std::chrono::steady_clock::now();
    try {
        if (node->nodeType == NodeType::Program) {
            auto prog = std::dynamic_pointer_cast<ProgramNode>(node);
            // Pre-register top-level functions so order of declaration doesn't matter
            for (const auto& stmt : prog->statements) {
                if (stmt && stmt->nodeType == NodeType::FuncDef) {
                    auto fn = std::dynamic_pointer_cast<FuncDefNode>(stmt);
                    functions_[fn->name] = fn;
                }
            }
            for (auto& stmt : prog->statements) {
                executeStatement(stmt);
            }
        } else {
            executeStatement(node);
        }
    } catch (const InterpreterException& e) {
        errors_.push_back(e.error);
    }
    auto t1 = std::chrono::steady_clock::now();
    executionTimeMs_ = std::chrono::duration<double, std::milli>(t1 - t0).count();
}

void MiniLangInterpreter::executeStatement(ASTNodePtr node) {
    if (!node) return;

    switch (node->nodeType) {
        case NodeType::FuncDef: {
            auto fn = std::dynamic_pointer_cast<FuncDefNode>(node);
            functions_[fn->name] = fn;
            std::string sig = fn->name + "(";
            for (size_t i = 0; i < fn->params.size(); i++) {
                sig += fn->params[i];
                if (i + 1 < fn->params.size()) sig += ", ";
            }
            sig += ")";
            recordTrace(fn->line, "FUNC_DEF", "Defined function " + sig);
            break;
        }
        case NodeType::Assign: {
            auto assign = std::dynamic_pointer_cast<AssignNode>(node);
            Value val = evaluateExpression(assign->value);
            setVar(assign->name, val);
            recordTrace(assign->line, "SET", assign->name + " = " + val.toString() + " (" + val.typeString() + ")");
            break;
        }
        case NodeType::IndexAssign: {
            auto ia = std::dynamic_pointer_cast<IndexAssignNode>(node);
            Value* target = lookupVar(ia->name);
            if (!target) {
                throwRuntime("undefined_variable", "Undefined variable '" + ia->name + "'", ia->line, ia->col);
            }
            if (target->type != ValueType::Array || !target->arrayVal) {
                throwRuntime("type_error", "Variable '" + ia->name + "' is not an array", ia->line, ia->col);
            }
            Value idxVal = evaluateExpression(ia->index);
            if (idxVal.type != ValueType::Int) {
                throwRuntime("type_error", "Array index must be an integer, got " + idxVal.typeString(), ia->line, ia->col);
            }
            int64_t idx = idxVal.intVal;
            if (idx < 0 || idx >= (int64_t)target->arrayVal->size()) {
                throwRuntime("index_out_of_bounds", "Array index " + std::to_string(idx) + " out of bounds (size " + std::to_string(target->arrayVal->size()) + ")", ia->line, ia->col);
            }
            Value val = evaluateExpression(ia->value);
            (*target->arrayVal)[(size_t)idx] = val;
            recordTrace(ia->line, "INDEX_SET", ia->name + "[" + std::to_string(idx) + "] = " + val.toString());
            break;
        }
        case NodeType::Print: {
            auto print = std::dynamic_pointer_cast<PrintNode>(node);
            Value val = evaluateExpression(print->expression);
            output_.push_back(val.toString());
            recordTrace(print->line, "PRINT", "Printed: " + val.toString());
            break;
        }
        case NodeType::ExprStmt: {
            auto es = std::dynamic_pointer_cast<ExprStmtNode>(node);
            evaluateExpression(es->expression);
            break;
        }
        case NodeType::If: {
            auto ifNode = std::dynamic_pointer_cast<IfNode>(node);
            Value cond = evaluateExpression(ifNode->condition);
            if (cond.type != ValueType::Bool) {
                throwRuntime("type_error", "IF condition must be a boolean, got " + cond.typeString(),
                             ifNode->line, ifNode->col);
            }
            recordTrace(ifNode->line, "IF", std::string("Condition evaluated to ") + (cond.boolVal ? "TRUE" : "FALSE"));
            if (cond.boolVal) {
                for (auto& stmt : ifNode->thenBranch) executeStatement(stmt);
                break;
            }
            bool matchedElif = false;
            for (const auto& eb : ifNode->elifBranches) {
                Value econd = evaluateExpression(eb.condition);
                if (econd.type != ValueType::Bool) {
                    throwRuntime("type_error", "ELIF condition must be a boolean, got " + econd.typeString(),
                                 eb.line, eb.col);
                }
                recordTrace(eb.line, "ELIF", std::string("Condition evaluated to ") + (econd.boolVal ? "TRUE" : "FALSE"));
                if (econd.boolVal) {
                    for (auto& stmt : eb.body) executeStatement(stmt);
                    matchedElif = true;
                    break;
                }
            }
            if (!matchedElif) {
                for (auto& stmt : ifNode->elseBranch) executeStatement(stmt);
            }
            break;
        }
        case NodeType::While: {
            auto whileNode = std::dynamic_pointer_cast<WhileNode>(node);
            while (true) {
                Value cond = evaluateExpression(whileNode->condition);
                if (cond.type != ValueType::Bool) {
                    throwRuntime("type_error", "WHILE condition must be a boolean, got " + cond.typeString(),
                                 whileNode->line, whileNode->col);
                }
                recordTrace(whileNode->line, "WHILE", std::string("Condition is ") + (cond.boolVal ? "TRUE (enter)" : "FALSE (exit)"));
                if (!cond.boolVal) break;

                loopIterations_++;
                if (loopIterations_ > MAX_LOOP_ITERATIONS) {
                    throwRuntime("execution_limit", "Execution limit exceeded: more than 100000 loop iterations",
                                 whileNode->line, whileNode->col);
                }

                try {
                    for (auto& stmt : whileNode->body) executeStatement(stmt);
                } catch (const BreakSignal&) {
                    break;
                } catch (const ContinueSignal&) {
                    continue;
                }
            }
            break;
        }
        case NodeType::For: {
            auto forNode = std::dynamic_pointer_cast<ForNode>(node);
            Value startVal = evaluateExpression(forNode->startExpr);
            Value endVal = evaluateExpression(forNode->endExpr);
            Value stepVal = forNode->stepExpr ? evaluateExpression(forNode->stepExpr) : Value::makeInt(1);

            if (startVal.type != ValueType::Int || endVal.type != ValueType::Int || stepVal.type != ValueType::Int) {
                throwRuntime("type_error", "FOR loop start, end, and step must be integers", forNode->line, forNode->col);
            }
            if (stepVal.intVal == 0) {
                throwRuntime("invalid_step", "FOR loop STEP cannot be 0", forNode->line, forNode->col);
            }

            int64_t cur = startVal.intVal;
            int64_t end = endVal.intVal;
            int64_t step = stepVal.intVal;

            while ((step > 0 && cur <= end) || (step < 0 && cur >= end)) {
                setVar(forNode->varName, Value::makeInt(cur));
                recordTrace(forNode->line, "FOR", forNode->varName + " = " + std::to_string(cur) + " (to " + std::to_string(end) + ")");

                loopIterations_++;
                if (loopIterations_ > MAX_LOOP_ITERATIONS) {
                    throwRuntime("execution_limit", "Execution limit exceeded: more than 100000 loop iterations",
                                 forNode->line, forNode->col);
                }

                try {
                    for (auto& stmt : forNode->body) executeStatement(stmt);
                } catch (const BreakSignal&) {
                    break;
                } catch (const ContinueSignal&) {
                    cur += step;
                    continue;
                }
                cur += step;
            }
            break;
        }
        case NodeType::Break: {
            recordTrace(node->line, "BREAK", "Exiting loop");
            throw BreakSignal();
        }
        case NodeType::Continue: {
            recordTrace(node->line, "CONTINUE", "Skipping to next iteration");
            throw ContinueSignal();
        }
        case NodeType::Return: {
            auto ret = std::dynamic_pointer_cast<ReturnNode>(node);
            Value val = ret->expression ? evaluateExpression(ret->expression) : Value::makeNone();
            recordTrace(ret->line, "RETURN", "Returning " + val.toString() + " (" + val.typeString() + ")");
            throw ReturnSignal{val};
        }
        default:
            break;
    }
}

Value MiniLangInterpreter::evaluateExpression(ASTNodePtr node) {
    if (!node) return Value();

    switch (node->nodeType) {
        case NodeType::Literal: {
            auto lit = std::dynamic_pointer_cast<LiteralNode>(node);
            return lit->value;
        }
        case NodeType::Variable: {
            auto var = std::dynamic_pointer_cast<VariableNode>(node);
            Value* found = lookupVar(var->name);
            if (!found) {
                throwRuntime("undefined_variable", "Undefined variable '" + var->name + "'",
                             var->line, var->col);
            }
            return *found;
        }
        case NodeType::ArrayLiteral: {
            auto arr = std::dynamic_pointer_cast<ArrayLiteralNode>(node);
            std::vector<Value> elems;
            for (const auto& el : arr->elements) {
                elems.push_back(evaluateExpression(el));
            }
            return Value::makeArray(elems);
        }
        case NodeType::IndexExpr: {
            auto idx = std::dynamic_pointer_cast<IndexExprNode>(node);
            Value obj = evaluateExpression(idx->object);
            Value indexVal = evaluateExpression(idx->index);
            if (indexVal.type != ValueType::Int) {
                throwRuntime("type_error", "Index must be an integer, got " + indexVal.typeString(), idx->line, idx->col);
            }
            int64_t i = indexVal.intVal;
            if (obj.type == ValueType::Array && obj.arrayVal) {
                if (i < 0 || i >= (int64_t)obj.arrayVal->size()) {
                    throwRuntime("index_out_of_bounds", "Array index " + std::to_string(i) + " out of bounds", idx->line, idx->col);
                }
                return (*obj.arrayVal)[(size_t)i];
            }
            if (obj.type == ValueType::String) {
                if (i < 0 || i >= (int64_t)obj.strVal.size()) {
                    throwRuntime("index_out_of_bounds", "String index " + std::to_string(i) + " out of bounds", idx->line, idx->col);
                }
                return Value::makeString(std::string(1, obj.strVal[(size_t)i]));
            }
            throwRuntime("type_error", "Cannot index value of type " + obj.typeString(), idx->line, idx->col);
        }
        case NodeType::CallExpr: {
            auto call = std::dynamic_pointer_cast<CallExprNode>(node);
            std::vector<Value> args;
            for (const auto& a : call->args) {
                args.push_back(evaluateExpression(a));
            }
            return evalCall(call->callee, args, call->line, call->col);
        }
        case NodeType::BinaryExpr: {
            auto bin = std::dynamic_pointer_cast<BinaryExprNode>(node);
            Value left = evaluateExpression(bin->left);
            if (bin->op == "AND") {
                if (left.type != ValueType::Bool)
                    throwRuntime("type_error", "AND operand must be boolean, got " + left.typeString(), bin->line, bin->col);
                if (!left.boolVal) return Value::makeBool(false);
                Value right = evaluateExpression(bin->right);
                if (right.type != ValueType::Bool)
                    throwRuntime("type_error", "AND operand must be boolean, got " + right.typeString(), bin->line, bin->col);
                return Value::makeBool(right.boolVal);
            }
            if (bin->op == "OR") {
                if (left.type != ValueType::Bool)
                    throwRuntime("type_error", "OR operand must be boolean, got " + left.typeString(), bin->line, bin->col);
                if (left.boolVal) return Value::makeBool(true);
                Value right = evaluateExpression(bin->right);
                if (right.type != ValueType::Bool)
                    throwRuntime("type_error", "OR operand must be boolean, got " + right.typeString(), bin->line, bin->col);
                return Value::makeBool(right.boolVal);
            }
            Value right = evaluateExpression(bin->right);
            return evalBinary(bin->op, left, right, bin->line, bin->col);
        }
        case NodeType::UnaryExpr: {
            auto un = std::dynamic_pointer_cast<UnaryExprNode>(node);
            Value operand = evaluateExpression(un->operand);
            return evalUnary(un->op, operand, un->line, un->col);
        }
        default:
            return Value();
    }
}

Value MiniLangInterpreter::evalBuiltin(const std::string& name, const std::vector<Value>& args, int line, int col) {
    if (name == "LEN") {
        if (args[0].type == ValueType::Array && args[0].arrayVal) return Value::makeInt((int64_t)args[0].arrayVal->size());
        if (args[0].type == ValueType::String) return Value::makeInt((int64_t)args[0].strVal.size());
        throwRuntime("type_error", "LEN() requires a string or array, got " + args[0].typeString(), line, col);
    }
    if (name == "TYPE") {
        return Value::makeString(args[0].typeString());
    }
    if (name == "STR") {
        return Value::makeString(args[0].toString());
    }
    if (name == "INT") {
        if (args[0].type == ValueType::Int) return args[0];
        if (args[0].type == ValueType::Float) return Value::makeInt((int64_t)args[0].floatVal);
        if (args[0].type == ValueType::Bool) return Value::makeInt(args[0].boolVal ? 1 : 0);
        if (args[0].type == ValueType::String) {
            try { return Value::makeInt(std::stoll(args[0].strVal)); }
            catch (...) { throwRuntime("value_error", "Cannot convert '" + args[0].strVal + "' to int", line, col); }
        }
        throwRuntime("type_error", "Cannot convert " + args[0].typeString() + " to int", line, col);
    }
    if (name == "PUSH") {
        if (args[0].type != ValueType::Array || !args[0].arrayVal)
            throwRuntime("type_error", "PUSH() requires an array as first argument", line, col);
        args[0].arrayVal->push_back(args[1]);
        recordTrace(line, "BUILTIN", "PUSH -> " + args[0].toString());
        return args[0];
    }
    if (name == "POP") {
        if (args[0].type != ValueType::Array || !args[0].arrayVal)
            throwRuntime("type_error", "POP() requires an array", line, col);
        if (args[0].arrayVal->empty())
            throwRuntime("index_out_of_bounds", "POP() called on empty array", line, col);
        Value v = args[0].arrayVal->back();
        args[0].arrayVal->pop_back();
        recordTrace(line, "BUILTIN", "POP -> " + v.toString());
        return v;
    }
    throwRuntime("undefined_function", "Unknown function '" + name + "'", line, col);
}

Value MiniLangInterpreter::evalCall(const std::string& callee, const std::vector<Value>& args, int line, int col) {
    // Core built-in functions
    if (callee == "LEN" || callee == "TYPE" || callee == "STR" ||
        callee == "INT" || callee == "PUSH" || callee == "POP") {
        return evalBuiltin(callee, args, line, col);
    }

    auto it = functions_.find(callee);
    if (it == functions_.end()) {
        throwRuntime("undefined_function", "Undefined function '" + callee + "'", line, col);
    }
    auto fn = it->second;
    if (args.size() != fn->params.size()) {
        throwRuntime("arity_mismatch", "Function '" + callee + "' expects " + std::to_string(fn->params.size()) +
                     " argument(s), got " + std::to_string(args.size()), line, col);
    }
    if ((int)scopes_.size() >= MAX_CALL_DEPTH) {
        throwRuntime("stack_overflow", "Recursion depth limit (" + std::to_string(MAX_CALL_DEPTH) + ") exceeded", line, col);
    }

    // Build readable frame name with args
    std::string argSummary;
    for (size_t i = 0; i < args.size(); i++) {
        argSummary += args[i].toString();
        if (i + 1 < args.size()) argSummary += ", ";
    }
    std::string frameName = callee + "(" + argSummary + ")";

    ScopeFrame frame;
    frame.scopeName = frameName;
    for (size_t i = 0; i < fn->params.size(); i++) {
        frame.vars[fn->params[i]] = args[i];
    }

    scopes_.push_back(frame);
    if ((int)scopes_.size() > maxCallDepth_) {
        maxCallDepth_ = (int)scopes_.size();
    }
    recordTrace(line, "CALL", "Entered " + frameName);

    Value retVal = Value::makeNone();
    try {
        for (auto& stmt : fn->body) {
            executeStatement(stmt);
        }
    } catch (const ReturnSignal& rs) {
        retVal = rs.value;
    } catch (...) {
        scopes_.pop_back();
        throw;
    }

    scopes_.pop_back();
    return retVal;
}

Value MiniLangInterpreter::evalBinary(const std::string& op, const Value& left, const Value& right, int line, int col) {
    if (op == "+" && left.type == ValueType::String && right.type == ValueType::String) {
        return Value::makeString(left.strVal + right.strVal);
    }

    if (op == "+" || op == "-" || op == "*" || op == "/" || op == "%") {
        if ((left.type != ValueType::Int && left.type != ValueType::Float) ||
            (right.type != ValueType::Int && right.type != ValueType::Float)) {
            throwRuntime("type_error",
                "Cannot apply '" + op + "' to " + left.typeString() + " and " + right.typeString(),
                line, col);
        }

        if (op == "%") {
            if (left.type != ValueType::Int || right.type != ValueType::Int) {
                throwRuntime("type_error", "Modulo operator '%' requires integer operands", line, col);
            }
            if (right.intVal == 0) {
                throwRuntime("division_by_zero", "Modulo by zero", line, col);
            }
            return Value::makeInt(left.intVal % right.intVal);
        }

        if (op == "/") {
            if (left.type == ValueType::Int && right.type == ValueType::Int) {
                if (right.intVal == 0) throwRuntime("division_by_zero", "Division by zero", line, col);
            } else {
                double rv = (right.type == ValueType::Int) ? (double)right.intVal : right.floatVal;
                if (rv == 0.0) throwRuntime("division_by_zero", "Division by zero", line, col);
            }
        }

        if (left.type == ValueType::Int && right.type == ValueType::Int) {
            int64_t l = left.intVal, r = right.intVal;
            if (op == "+") return Value::makeInt(l + r);
            if (op == "-") return Value::makeInt(l - r);
            if (op == "*") return Value::makeInt(l * r);
            if (op == "/") return Value::makeInt(l / r);
        }

        double l = (left.type == ValueType::Int) ? (double)left.intVal : left.floatVal;
        double r = (right.type == ValueType::Int) ? (double)right.intVal : right.floatVal;
        if (op == "+") return Value::makeFloat(l + r);
        if (op == "-") return Value::makeFloat(l - r);
        if (op == "*") return Value::makeFloat(l * r);
        if (op == "/") return Value::makeFloat(l / r);
    }

    if (op == "==" || op == "!=") {
        if (left.type != right.type) {
            if ((left.type == ValueType::Int || left.type == ValueType::Float) &&
                (right.type == ValueType::Int || right.type == ValueType::Float)) {
                double l = (left.type == ValueType::Int) ? (double)left.intVal : left.floatVal;
                double r = (right.type == ValueType::Int) ? (double)right.intVal : right.floatVal;
                if (op == "==") return Value::makeBool(l == r);
                return Value::makeBool(l != r);
            }
            throwRuntime("type_error",
                "Cannot compare " + left.typeString() + " and " + right.typeString(),
                line, col);
        }
        bool equal = false;
        switch (left.type) {
            case ValueType::Int: equal = left.intVal == right.intVal; break;
            case ValueType::Float: equal = left.floatVal == right.floatVal; break;
            case ValueType::String: equal = left.strVal == right.strVal; break;
            case ValueType::Bool: equal = left.boolVal == right.boolVal; break;
            case ValueType::None: equal = true; break;
            case ValueType::Array: equal = left.toString() == right.toString(); break;
        }
        if (op == "==") return Value::makeBool(equal);
        return Value::makeBool(!equal);
    }

    if (op == ">" || op == "<" || op == ">=" || op == "<=") {
        if ((left.type != ValueType::Int && left.type != ValueType::Float) ||
            (right.type != ValueType::Int && right.type != ValueType::Float)) {
            throwRuntime("type_error",
                "Cannot apply '" + op + "' to " + left.typeString() + " and " + right.typeString(),
                line, col);
        }
        double l = (left.type == ValueType::Int) ? (double)left.intVal : left.floatVal;
        double r = (right.type == ValueType::Int) ? (double)right.intVal : right.floatVal;
        if (op == ">")  return Value::makeBool(l > r);
        if (op == "<")  return Value::makeBool(l < r);
        if (op == ">=") return Value::makeBool(l >= r);
        if (op == "<=") return Value::makeBool(l <= r);
    }

    throwRuntime("type_error", "Unknown operator '" + op + "'", line, col);
}

Value MiniLangInterpreter::evalUnary(const std::string& op, const Value& operand, int line, int col) {
    if (op == "-") {
        if (operand.type == ValueType::Int) return Value::makeInt(-operand.intVal);
        if (operand.type == ValueType::Float) return Value::makeFloat(-operand.floatVal);
        throwRuntime("type_error", "Cannot negate " + operand.typeString(), line, col);
    }
    if (op == "NOT") {
        if (operand.type != ValueType::Bool) {
            throwRuntime("type_error", "NOT operand must be boolean, got " + operand.typeString(), line, col);
        }
        return Value::makeBool(!operand.boolVal);
    }
    throwRuntime("type_error", "Unknown unary operator '" + op + "'", line, col);
}

std::vector<SymbolEntry> MiniLangInterpreter::getSymbols() const {
    std::vector<SymbolEntry> result;
    // Emit variables from all active scopes (innermost first or global first)
    for (size_t s = 0; s < scopes_.size(); s++) {
        const auto& frame = scopes_[s];
        std::vector<SymbolEntry> frameEntries;
        for (auto it = frame.vars.begin(); it != frame.vars.end(); ++it) {
            SymbolEntry entry;
            entry.name = it->first;
            entry.type = it->second.typeString();
            entry.value = it->second.toString();
            entry.scope = frame.scopeName;
            frameEntries.push_back(entry);
        }
        std::sort(frameEntries.begin(), frameEntries.end(), [](const SymbolEntry& a, const SymbolEntry& b) {
            return a.name < b.name;
        });
        for (const auto& e : frameEntries) result.push_back(e);
    }

    // Also include defined functions in global scope
    std::vector<SymbolEntry> fnEntries;
    for (auto it = functions_.begin(); it != functions_.end(); ++it) {
        SymbolEntry entry;
        entry.name = it->first;
        entry.type = "func";
        std::string sig = "FUNC(";
        for (size_t i = 0; i < it->second->params.size(); i++) {
            sig += it->second->params[i];
            if (i + 1 < it->second->params.size()) sig += ", ";
        }
        sig += ")";
        entry.value = sig;
        entry.scope = "global";
        fnEntries.push_back(entry);
    }
    std::sort(fnEntries.begin(), fnEntries.end(), [](const SymbolEntry& a, const SymbolEntry& b) {
        return a.name < b.name;
    });
    for (const auto& e : fnEntries) result.push_back(e);

    return result;
}
