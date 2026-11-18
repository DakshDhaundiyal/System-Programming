#pragma once
#include <string>
#include <vector>
#include <memory>
#include <cstdint>

// Forward declaration
class ASTNode;

using ASTNodePtr = std::shared_ptr<ASTNode>;

enum class NodeType {
    Program,
    Assign,
    IndexAssign,
    Print,
    If,
    While,
    For,
    Break,
    Continue,
    FuncDef,
    Return,
    ExprStmt,
    CallExpr,
    ArrayLiteral,
    IndexExpr,
    BinaryExpr,
    UnaryExpr,
    Literal,
    Variable
};

// Value types in MiniLang
enum class ValueType {
    Int,
    Float,
    String,
    Bool,
    Array,
    None
};

struct Value {
    ValueType type;
    int64_t intVal = 0;
    double floatVal = 0.0;
    std::string strVal;
    bool boolVal = false;
    std::shared_ptr<std::vector<Value>> arrayVal;

    Value() : type(ValueType::None) {}
    static Value makeInt(int64_t v) { Value val; val.type = ValueType::Int; val.intVal = v; return val; }
    static Value makeFloat(double v) { Value val; val.type = ValueType::Float; val.floatVal = v; return val; }
    static Value makeString(const std::string& v) { Value val; val.type = ValueType::String; val.strVal = v; return val; }
    static Value makeBool(bool v) { Value val; val.type = ValueType::Bool; val.boolVal = v; return val; }
    static Value makeArray(const std::vector<Value>& elems = {}) {
        Value val;
        val.type = ValueType::Array;
        val.arrayVal = std::make_shared<std::vector<Value>>(elems);
        return val;
    }
    static Value makeNone() { return Value(); }

    std::string toString() const;
    std::string typeString() const;
};

class ASTNode {
public:
    NodeType nodeType;
    int line;
    int col;

    virtual ~ASTNode() = default;
    virtual std::string toJSON(int indent = 0) const = 0;

protected:
    ASTNode(NodeType type, int line, int col)
        : nodeType(type), line(line), col(col) {}

    std::string ind(int level) const;
};

// Program node (root)
class ProgramNode : public ASTNode {
public:
    std::vector<ASTNodePtr> statements;

    ProgramNode() : ASTNode(NodeType::Program, 1, 1) {}
    std::string toJSON(int indent = 0) const override;
};

// SET x = expr
class AssignNode : public ASTNode {
public:
    std::string name;
    ASTNodePtr value;

    AssignNode(const std::string& name, ASTNodePtr value, int line, int col)
        : ASTNode(NodeType::Assign, line, col), name(name), value(std::move(value)) {}
    std::string toJSON(int indent = 0) const override;
};

// SET arr[idx] = expr
class IndexAssignNode : public ASTNode {
public:
    std::string name;
    ASTNodePtr index;
    ASTNodePtr value;

    IndexAssignNode(const std::string& name, ASTNodePtr index, ASTNodePtr value, int line, int col)
        : ASTNode(NodeType::IndexAssign, line, col), name(name), index(std::move(index)), value(std::move(value)) {}
    std::string toJSON(int indent = 0) const override;
};

// PRINT expr
class PrintNode : public ASTNode {
public:
    ASTNodePtr expression;

    PrintNode(ASTNodePtr expr, int line, int col)
        : ASTNode(NodeType::Print, line, col), expression(std::move(expr)) {}
    std::string toJSON(int indent = 0) const override;
};

struct ElifBranch {
    ASTNodePtr condition;
    std::vector<ASTNodePtr> body;
    int line;
    int col;
};

// IF expr ... (ELIF expr ...)* (ELSE ...)? END
class IfNode : public ASTNode {
public:
    ASTNodePtr condition;
    std::vector<ASTNodePtr> thenBranch;
    std::vector<ElifBranch> elifBranches;
    std::vector<ASTNodePtr> elseBranch;

    IfNode(ASTNodePtr cond, int line, int col)
        : ASTNode(NodeType::If, line, col), condition(std::move(cond)) {}
    std::string toJSON(int indent = 0) const override;
};

// WHILE expr ... END
class WhileNode : public ASTNode {
public:
    ASTNodePtr condition;
    std::vector<ASTNodePtr> body;

    WhileNode(ASTNodePtr cond, int line, int col)
        : ASTNode(NodeType::While, line, col), condition(std::move(cond)) {}
    std::string toJSON(int indent = 0) const override;
};

// FOR var = start TO end [STEP step] ... END
class ForNode : public ASTNode {
public:
    std::string varName;
    ASTNodePtr startExpr;
    ASTNodePtr endExpr;
    ASTNodePtr stepExpr; // nullptr means default 1
    std::vector<ASTNodePtr> body;

    ForNode(const std::string& varName, ASTNodePtr startExpr, ASTNodePtr endExpr, ASTNodePtr stepExpr, int line, int col)
        : ASTNode(NodeType::For, line, col), varName(varName),
          startExpr(std::move(startExpr)), endExpr(std::move(endExpr)), stepExpr(std::move(stepExpr)) {}
    std::string toJSON(int indent = 0) const override;
};

// BREAK
class BreakNode : public ASTNode {
public:
    BreakNode(int line, int col) : ASTNode(NodeType::Break, line, col) {}
    std::string toJSON(int indent = 0) const override;
};

// CONTINUE
class ContinueNode : public ASTNode {
public:
    ContinueNode(int line, int col) : ASTNode(NodeType::Continue, line, col) {}
    std::string toJSON(int indent = 0) const override;
};

// FUNC name(p1, p2) ... END
class FuncDefNode : public ASTNode {
public:
    std::string name;
    std::vector<std::string> params;
    std::vector<ASTNodePtr> body;

    FuncDefNode(const std::string& name, const std::vector<std::string>& params, int line, int col)
        : ASTNode(NodeType::FuncDef, line, col), name(name), params(params) {}
    std::string toJSON(int indent = 0) const override;
};

// RETURN expr?
class ReturnNode : public ASTNode {
public:
    ASTNodePtr expression; // may be nullptr

    ReturnNode(ASTNodePtr expr, int line, int col)
        : ASTNode(NodeType::Return, line, col), expression(std::move(expr)) {}
    std::string toJSON(int indent = 0) const override;
};

// Standalone expression statement (e.g., func call)
class ExprStmtNode : public ASTNode {
public:
    ASTNodePtr expression;

    ExprStmtNode(ASTNodePtr expr, int line, int col)
        : ASTNode(NodeType::ExprStmt, line, col), expression(std::move(expr)) {}
    std::string toJSON(int indent = 0) const override;
};

// Function call: name(arg1, arg2)
class CallExprNode : public ASTNode {
public:
    std::string callee;
    std::vector<ASTNodePtr> args;

    CallExprNode(const std::string& callee, std::vector<ASTNodePtr> args, int line, int col)
        : ASTNode(NodeType::CallExpr, line, col), callee(callee), args(std::move(args)) {}
    std::string toJSON(int indent = 0) const override;
};

// Array literal: [e1, e2, ...]
class ArrayLiteralNode : public ASTNode {
public:
    std::vector<ASTNodePtr> elements;

    ArrayLiteralNode(std::vector<ASTNodePtr> elements, int line, int col)
        : ASTNode(NodeType::ArrayLiteral, line, col), elements(std::move(elements)) {}
    std::string toJSON(int indent = 0) const override;
};

// Index access: expr[index]
class IndexExprNode : public ASTNode {
public:
    ASTNodePtr object;
    ASTNodePtr index;

    IndexExprNode(ASTNodePtr object, ASTNodePtr index, int line, int col)
        : ASTNode(NodeType::IndexExpr, line, col), object(std::move(object)), index(std::move(index)) {}
    std::string toJSON(int indent = 0) const override;
};

// Binary expression: left op right
class BinaryExprNode : public ASTNode {
public:
    std::string op;
    ASTNodePtr left;
    ASTNodePtr right;

    BinaryExprNode(const std::string& op, ASTNodePtr left, ASTNodePtr right, int line, int col)
        : ASTNode(NodeType::BinaryExpr, line, col), op(op),
          left(std::move(left)), right(std::move(right)) {}
    std::string toJSON(int indent = 0) const override;
};

// Unary expression: op operand
class UnaryExprNode : public ASTNode {
public:
    std::string op;
    ASTNodePtr operand;

    UnaryExprNode(const std::string& op, ASTNodePtr operand, int line, int col)
        : ASTNode(NodeType::UnaryExpr, line, col), op(op), operand(std::move(operand)) {}
    std::string toJSON(int indent = 0) const override;
};

// Literal value
class LiteralNode : public ASTNode {
public:
    Value value;

    LiteralNode(const Value& val, int line, int col)
        : ASTNode(NodeType::Literal, line, col), value(val) {}
    std::string toJSON(int indent = 0) const override;
};

// Variable reference
class VariableNode : public ASTNode {
public:
    std::string name;

    VariableNode(const std::string& name, int line, int col)
        : ASTNode(NodeType::Variable, line, col), name(name) {}
    std::string toJSON(int indent = 0) const override;
};

std::string nodeTypeToString(NodeType type);
