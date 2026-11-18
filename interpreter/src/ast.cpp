#include "ast.h"
#include "json.h"
#include <sstream>

std::string Value::toString() const {
    switch (type) {
        case ValueType::Int: return std::to_string(intVal);
        case ValueType::Float: {
            std::ostringstream oss;
            oss << floatVal;
            std::string s = oss.str();
            if (s.find('.') == std::string::npos && s.find('e') == std::string::npos && s.find('E') == std::string::npos) {
                s += ".0";
            }
            return s;
        }
        case ValueType::String: return strVal;
        case ValueType::Bool: return boolVal ? "true" : "false";
        case ValueType::Array: {
            std::string res = "[";
            if (arrayVal) {
                for (size_t i = 0; i < arrayVal->size(); i++) {
                    const Value& el = (*arrayVal)[i];
                    if (el.type == ValueType::String) {
                        res += "\"" + el.strVal + "\"";
                    } else {
                        res += el.toString();
                    }
                    if (i + 1 < arrayVal->size()) res += ", ";
                }
            }
            res += "]";
            return res;
        }
        case ValueType::None: return "none";
    }
    return "unknown";
}

std::string Value::typeString() const {
    switch (type) {
        case ValueType::Int: return "int";
        case ValueType::Float: return "float";
        case ValueType::String: return "string";
        case ValueType::Bool: return "bool";
        case ValueType::Array: return "array";
        case ValueType::None: return "none";
    }
    return "unknown";
}

std::string nodeTypeToString(NodeType type) {
    switch (type) {
        case NodeType::Program: return "Program";
        case NodeType::Assign: return "Assign";
        case NodeType::IndexAssign: return "IndexAssign";
        case NodeType::Print: return "Print";
        case NodeType::If: return "If";
        case NodeType::While: return "While";
        case NodeType::For: return "For";
        case NodeType::Break: return "Break";
        case NodeType::Continue: return "Continue";
        case NodeType::FuncDef: return "FuncDef";
        case NodeType::Return: return "Return";
        case NodeType::ExprStmt: return "ExprStmt";
        case NodeType::CallExpr: return "CallExpr";
        case NodeType::ArrayLiteral: return "ArrayLiteral";
        case NodeType::IndexExpr: return "IndexExpr";
        case NodeType::BinaryExpr: return "BinaryExpr";
        case NodeType::UnaryExpr: return "UnaryExpr";
        case NodeType::Literal: return "Literal";
        case NodeType::Variable: return "Variable";
    }
    return "Unknown";
}

std::string ASTNode::ind(int level) const {
    return std::string(level * 2, ' ');
}

std::string ProgramNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Program\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"body\": [\n";
    for (size_t j = 0; j < statements.size(); j++) {
        result += statements[j]->toJSON(indent + 2);
        if (j + 1 < statements.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string AssignNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Assign\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(name) + ",\n";
    result += i1 + "\"value\": \n" + value->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string IndexAssignNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"IndexAssign\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(name) + ",\n";
    result += i1 + "\"index\": \n" + index->toJSON(indent + 2) + ",\n";
    result += i1 + "\"value\": \n" + value->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string PrintNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Print\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"expression\": \n" + expression->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string IfNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string i2 = ind(indent + 2);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"If\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"condition\": \n" + condition->toJSON(indent + 2) + ",\n";
    result += i1 + "\"thenBranch\": [\n";
    for (size_t j = 0; j < thenBranch.size(); j++) {
        result += thenBranch[j]->toJSON(indent + 2);
        if (j + 1 < thenBranch.size()) result += ",";
        result += "\n";
    }
    result += i1 + "],\n";
    if (!elifBranches.empty()) {
        result += i1 + "\"elifBranches\": [\n";
        for (size_t k = 0; k < elifBranches.size(); k++) {
            const auto& eb = elifBranches[k];
            result += i2 + "{\n";
            result += ind(indent + 3) + "\"type\": \"Elif\",\n";
            result += ind(indent + 3) + "\"line\": " + std::to_string(eb.line) + ",\n";
            result += ind(indent + 3) + "\"col\": " + std::to_string(eb.col) + ",\n";
            result += ind(indent + 3) + "\"condition\": \n" + eb.condition->toJSON(indent + 4) + ",\n";
            result += ind(indent + 3) + "\"body\": [\n";
            for (size_t j = 0; j < eb.body.size(); j++) {
                result += eb.body[j]->toJSON(indent + 4);
                if (j + 1 < eb.body.size()) result += ",";
                result += "\n";
            }
            result += ind(indent + 3) + "]\n";
            result += i2 + "}";
            if (k + 1 < elifBranches.size()) result += ",";
            result += "\n";
        }
        result += i1 + "],\n";
    }
    result += i1 + "\"elseBranch\": [\n";
    for (size_t j = 0; j < elseBranch.size(); j++) {
        result += elseBranch[j]->toJSON(indent + 2);
        if (j + 1 < elseBranch.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string WhileNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"While\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"condition\": \n" + condition->toJSON(indent + 2) + ",\n";
    result += i1 + "\"body\": [\n";
    for (size_t j = 0; j < body.size(); j++) {
        result += body[j]->toJSON(indent + 2);
        if (j + 1 < body.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string ForNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"For\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(varName) + ",\n";
    result += i1 + "\"start\": \n" + startExpr->toJSON(indent + 2) + ",\n";
    result += i1 + "\"end\": \n" + endExpr->toJSON(indent + 2) + ",\n";
    if (stepExpr) {
        result += i1 + "\"step\": \n" + stepExpr->toJSON(indent + 2) + ",\n";
    }
    result += i1 + "\"body\": [\n";
    for (size_t j = 0; j < body.size(); j++) {
        result += body[j]->toJSON(indent + 2);
        if (j + 1 < body.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string BreakNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    return i + "{\n" + i1 + "\"type\": \"Break\",\n" + i1 + "\"line\": " + std::to_string(line) + ",\n" + i1 + "\"col\": " + std::to_string(col) + "\n" + i + "}";
}

std::string ContinueNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    return i + "{\n" + i1 + "\"type\": \"Continue\",\n" + i1 + "\"line\": " + std::to_string(line) + ",\n" + i1 + "\"col\": " + std::to_string(col) + "\n" + i + "}";
}

std::string FuncDefNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"FuncDef\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(name) + ",\n";
    result += i1 + "\"params\": [";
    for (size_t p = 0; p < params.size(); p++) {
        result += jsonEscape(params[p]);
        if (p + 1 < params.size()) result += ", ";
    }
    result += "],\n";
    result += i1 + "\"body\": [\n";
    for (size_t j = 0; j < body.size(); j++) {
        result += body[j]->toJSON(indent + 2);
        if (j + 1 < body.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string ReturnNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Return\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col);
    if (expression) {
        result += ",\n" + i1 + "\"expression\": \n" + expression->toJSON(indent + 2) + "\n";
    } else {
        result += "\n";
    }
    result += i + "}";
    return result;
}

std::string ExprStmtNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"ExprStmt\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"expression\": \n" + expression->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string CallExprNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"CallExpr\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(callee) + ",\n";
    result += i1 + "\"args\": [\n";
    for (size_t j = 0; j < args.size(); j++) {
        result += args[j]->toJSON(indent + 2);
        if (j + 1 < args.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string ArrayLiteralNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"ArrayLiteral\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"elements\": [\n";
    for (size_t j = 0; j < elements.size(); j++) {
        result += elements[j]->toJSON(indent + 2);
        if (j + 1 < elements.size()) result += ",";
        result += "\n";
    }
    result += i1 + "]\n";
    result += i + "}";
    return result;
}

std::string IndexExprNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"IndexExpr\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"object\": \n" + object->toJSON(indent + 2) + ",\n";
    result += i1 + "\"index\": \n" + index->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string BinaryExprNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"BinaryExpr\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"op\": " + jsonEscape(op) + ",\n";
    result += i1 + "\"left\": \n" + left->toJSON(indent + 2) + ",\n";
    result += i1 + "\"right\": \n" + right->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string UnaryExprNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"UnaryExpr\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"op\": " + jsonEscape(op) + ",\n";
    result += i1 + "\"operand\": \n" + operand->toJSON(indent + 2) + "\n";
    result += i + "}";
    return result;
}

std::string LiteralNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Literal\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"valueType\": " + jsonEscape(value.typeString()) + ",\n";
    if (value.type == ValueType::String) {
        result += i1 + "\"value\": " + jsonEscape(value.strVal) + "\n";
    } else if (value.type == ValueType::Int) {
        result += i1 + "\"value\": " + std::to_string(value.intVal) + "\n";
    } else if (value.type == ValueType::Float) {
        std::ostringstream oss;
        oss << value.floatVal;
        result += i1 + "\"value\": " + oss.str() + "\n";
    } else if (value.type == ValueType::Bool) {
        result += i1 + "\"value\": " + (value.boolVal ? "true" : "false") + "\n";
    } else {
        result += i1 + "\"value\": null\n";
    }
    result += i + "}";
    return result;
}

std::string VariableNode::toJSON(int indent) const {
    std::string i = ind(indent);
    std::string i1 = ind(indent + 1);
    std::string result = i + "{\n";
    result += i1 + "\"type\": \"Variable\",\n";
    result += i1 + "\"line\": " + std::to_string(line) + ",\n";
    result += i1 + "\"col\": " + std::to_string(col) + ",\n";
    result += i1 + "\"name\": " + jsonEscape(name) + "\n";
    result += i + "}";
    return result;
}
