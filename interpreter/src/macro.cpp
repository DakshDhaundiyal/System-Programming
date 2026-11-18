#include "macro.h"
#include <cctype>
#include <sstream>

MacroPreprocessor::MacroPreprocessor() : expansionCount_(0) {}

std::string MacroPreprocessor::trim(const std::string& s) {
    size_t start = 0;
    while (start < s.size() && (s[start] == ' ' || s[start] == '\t' || s[start] == '\r')) start++;
    size_t end = s.size();
    while (end > start && (s[end - 1] == ' ' || s[end - 1] == '\t' || s[end - 1] == '\r')) end--;
    return s.substr(start, end - start);
}

std::vector<std::string> MacroPreprocessor::splitLines(const std::string& s) {
    std::vector<std::string> lines;
    std::string cur;
    for (size_t i = 0; i < s.size(); i++) {
        if (s[i] == '\r') continue;
        if (s[i] == '\n') {
            lines.push_back(cur);
            cur.clear();
        } else {
            cur += s[i];
        }
    }
    if (!cur.empty() || (!s.empty() && s.back() == '\n')) {
        if (!cur.empty()) lines.push_back(cur);
    }
    return lines;
}

std::vector<std::string> MacroPreprocessor::splitArgs(const std::string& s) {
    std::vector<std::string> args;
    std::string trimmed = trim(s);
    if (trimmed.empty()) return args;

    std::string cur;
    int parenDepth = 0;
    int bracketDepth = 0;
    bool inStr = false;

    for (size_t i = 0; i < trimmed.size(); i++) {
        char c = trimmed[i];
        if (c == '"' && (i == 0 || trimmed[i - 1] != '\\')) {
            inStr = !inStr;
            cur += c;
        } else if (!inStr) {
            if (c == '(') { parenDepth++; cur += c; }
            else if (c == ')') { parenDepth--; cur += c; }
            else if (c == '[') { bracketDepth++; cur += c; }
            else if (c == ']') { bracketDepth--; cur += c; }
            else if (c == ',' && parenDepth == 0 && bracketDepth == 0) {
                args.push_back(trim(cur));
                cur.clear();
            } else {
                cur += c;
            }
        } else {
            cur += c;
        }
    }
    args.push_back(trim(cur));
    return args;
}

static bool isIdentChar(char c) {
    return std::isalnum(static_cast<unsigned char>(c)) || c == '_';
}

std::string MacroPreprocessor::replaceIdentifierToken(const std::string& line, const std::string& target, const std::string& replacement) {
    std::string out;
    bool inStr = false;
    size_t i = 0;
    while (i < line.size()) {
        char c = line[i];
        if (c == '"' && (i == 0 || line[i - 1] != '\\')) {
            inStr = !inStr;
            out += c;
            i++;
            continue;
        }
        if (!inStr && c == '#') {
            // Comment: copy rest of line unchanged
            out += line.substr(i);
            break;
        }
        if (!inStr && (std::isalpha(static_cast<unsigned char>(c)) || c == '_')) {
            size_t start = i;
            while (i < line.size() && isIdentChar(line[i])) i++;
            std::string word = line.substr(start, i - start);
            if (word == target) {
                out += replacement;
            } else {
                out += word;
            }
        } else {
            out += c;
            i++;
        }
    }
    return out;
}

std::string MacroPreprocessor::substitutePositional(const std::string& line, const std::vector<std::string>& actuals) {
    std::string out;
    bool inStr = false;
    size_t i = 0;
    while (i < line.size()) {
        char c = line[i];
        if (c == '"' && (i == 0 || line[i - 1] != '\\')) {
            inStr = !inStr;
            out += c;
            i++;
            continue;
        }
        if (!inStr && c == '&' && i + 1 < line.size() && std::isdigit(static_cast<unsigned char>(line[i + 1]))) {
            size_t j = i + 1;
            int idx = 0;
            while (j < line.size() && std::isdigit(static_cast<unsigned char>(line[j]))) {
                idx = idx * 10 + (line[j] - '0');
                j++;
            }
            if (idx >= 1 && idx <= (int)actuals.size()) {
                out += actuals[idx - 1];
            } else {
                out += line.substr(i, j - i);
            }
            i = j;
        } else {
            out += c;
            i++;
        }
    }
    return out;
}

bool MacroPreprocessor::parseMacroHeader(const std::string& trimmed, int lineNum, std::string& name, std::vector<std::string>& params) {
    // Expect: MACRO NAME(p1, p2) or MACRO NAME
    if (trimmed.size() < 6) {
        errors_.push_back({"invalid_macro", "Expected macro name after MACRO", lineNum, 1});
        return false;
    }
    std::string rest = trim(trimmed.substr(5));
    // Strip trailing comment if any
    bool inStr = false;
    for (size_t i = 0; i < rest.size(); i++) {
        if (rest[i] == '"') inStr = !inStr;
        else if (!inStr && rest[i] == '#') {
            rest = trim(rest.substr(0, i));
            break;
        }
    }

    size_t lparen = rest.find('(');
    if (lparen == std::string::npos) {
        name = trim(rest);
        params.clear();
    } else {
        name = trim(rest.substr(0, lparen));
        size_t rparen = rest.rfind(')');
        if (rparen == std::string::npos || rparen < lparen) {
            errors_.push_back({"invalid_macro", "Missing ')' in MACRO parameter list", lineNum, 1});
            return false;
        }
        std::string paramStr = rest.substr(lparen + 1, rparen - lparen - 1);
        params = splitArgs(paramStr);
    }

    if (name.empty() || !(std::isalpha(static_cast<unsigned char>(name[0])) || name[0] == '_')) {
        errors_.push_back({"invalid_macro", "Invalid macro name '" + name + "'", lineNum, 1});
        return false;
    }
    for (char c : name) {
        if (!isIdentChar(c)) {
            errors_.push_back({"invalid_macro", "Invalid macro name '" + name + "'", lineNum, 1});
            return false;
        }
    }
    for (const auto& p : params) {
        if (p.empty() || !(std::isalpha(static_cast<unsigned char>(p[0])) || p[0] == '_')) {
            errors_.push_back({"invalid_macro", "Invalid macro parameter '" + p + "'", lineNum, 1});
            return false;
        }
    }
    return true;
}

bool MacroPreprocessor::matchMacroInvocation(const std::string& trimmed, std::string& name, std::vector<std::string>& args, bool& hasParens) {
    if (trimmed.empty() || trimmed[0] == '#') return false;

    // Strip inline comment outside strings
    std::string clean = trimmed;
    bool inStr = false;
    for (size_t i = 0; i < clean.size(); i++) {
        if (clean[i] == '"' && (i == 0 || clean[i - 1] != '\\')) inStr = !inStr;
        else if (!inStr && clean[i] == '#') {
            clean = trim(clean.substr(0, i));
            break;
        }
    }
    if (clean.empty()) return false;

    // Extract leading identifier
    if (!(std::isalpha(static_cast<unsigned char>(clean[0])) || clean[0] == '_')) return false;
    size_t i = 0;
    while (i < clean.size() && isIdentChar(clean[i])) i++;
    std::string cand = clean.substr(0, i);

    if (macroLookup_.find(cand) == macroLookup_.end()) return false;

    std::string rest = trim(clean.substr(i));
    if (rest.empty()) {
        name = cand;
        args.clear();
        hasParens = false;
        return true;
    }
    if (rest.front() == '(' && rest.back() == ')') {
        name = cand;
        args = splitArgs(rest.substr(1, rest.size() - 2));
        hasParens = true;
        return true;
    }
    return false;
}

void MacroPreprocessor::expandMacro(const std::string& name, const std::vector<std::string>& args, int callLine, int depth, std::vector<std::string>& outLines) {
    if (depth > 20) {
        errors_.push_back({"macro_recursion", "Macro expansion depth limit (20) exceeded for '" + name + "'", callLine, 1});
        return;
    }

    int mntIdx = macroLookup_[name];
    const MNTEntry& entry = mnt_[mntIdx];

    if (args.size() != entry.params.size()) {
        errors_.push_back({
            "macro_arg_mismatch",
            "Macro '" + name + "' expects " + std::to_string(entry.params.size()) +
            " argument(s), got " + std::to_string(args.size()),
            callLine, 1
        });
        return;
    }

    // Record ALA entry
    ALAEntry alaEntry;
    alaEntry.macroName = name;
    alaEntry.line = callLine;
    for (size_t i = 0; i < entry.params.size(); i++) {
        alaEntry.mappings.push_back({(int)i + 1, entry.params[i], args[i]});
    }
    ala_.push_back(alaEntry);
    expansionCount_++;

    // Expand MDT lines starting from entry.mdtIndex until MEND
    for (size_t m = (size_t)entry.mdtIndex; m < mdt_.size(); m++) {
        const std::string& bodyLine = mdt_[m].line;
        if (trim(bodyLine) == "MEND") break;

        std::string expanded = substitutePositional(bodyLine, args);
        std::string trimmedExp = trim(expanded);

        // Check for nested macro call
        std::string nestedName;
        std::vector<std::string> nestedArgs;
        bool hasParens = false;
        if (matchMacroInvocation(trimmedExp, nestedName, nestedArgs, hasParens)) {
            expandMacro(nestedName, nestedArgs, callLine, depth + 1, outLines);
        } else {
            outLines.push_back(expanded);
        }
    }
}

std::string MacroPreprocessor::process(const std::string& source) {
    auto lines = splitLines(source);

    // Quick check: if no line starts with MACRO or MEND, return source verbatim!
    bool hasMacroDirective = false;
    for (const auto& l : lines) {
        std::string t = trim(l);
        if (t == "MEND" || t == "MACRO" ||
            (t.size() > 5 && t.substr(0, 5) == "MACRO" && (t[5] == ' ' || t[5] == '\t'))) {
            hasMacroDirective = true;
            break;
        }
    }
    if (!hasMacroDirective) {
        return source;
    }

    std::vector<std::string> outLines;
    bool inMacroDef = false;
    int macroStartLine = 0;
    std::vector<std::string> currentParams;

    for (size_t idx = 0; idx < lines.size(); idx++) {
        int lineNum = (int)idx + 1;
        const std::string& rawLine = lines[idx];
        std::string trimmed = trim(rawLine);

        if (!inMacroDef) {
            if (trimmed == "MEND") {
                errors_.push_back({"stray_mend", "Unexpected MEND without matching MACRO", lineNum, 1});
                continue;
            }
            if (trimmed == "MACRO" ||
                (trimmed.size() > 5 && trimmed.substr(0, 5) == "MACRO" && (trimmed[5] == ' ' || trimmed[5] == '\t'))) {
                std::string macroName;
                std::vector<std::string> params;
                if (!parseMacroHeader(trimmed, lineNum, macroName, params)) {
                    inMacroDef = true;
                    macroStartLine = lineNum;
                    currentParams.clear();
                    continue;
                }
                if (macroLookup_.count(macroName) > 0) {
                    errors_.push_back({"duplicate_macro", "Duplicate macro definition '" + macroName + "'", lineNum, 1});
                }

                MNTEntry mntEntry;
                mntEntry.index = (int)mnt_.size();
                mntEntry.name = macroName;
                mntEntry.params = params;
                mntEntry.mdtIndex = (int)mdt_.size();
                mntEntry.line = lineNum;

                macroLookup_[macroName] = mntEntry.index;
                mnt_.push_back(mntEntry);

                inMacroDef = true;
                macroStartLine = lineNum;
                currentParams = params;
                continue;
            }

            // Check if this line invokes a defined macro
            std::string callName;
            std::vector<std::string> callArgs;
            bool hasParens = false;
            if (matchMacroInvocation(trimmed, callName, callArgs, hasParens)) {
                expandMacro(callName, callArgs, lineNum, 1, outLines);
            } else {
                outLines.push_back(rawLine);
            }
        } else {
            if (trimmed == "MEND") {
                mdt_.push_back({(int)mdt_.size(), "MEND"});
                inMacroDef = false;
                currentParams.clear();
            } else {
                // Convert formal parameters to positional notation &1, &2, ... in MDT
                std::string mdtLine = rawLine;
                for (size_t p = 0; p < currentParams.size(); p++) {
                    mdtLine = replaceIdentifierToken(mdtLine, currentParams[p], "&" + std::to_string(p + 1));
                }
                mdt_.push_back({(int)mdt_.size(), mdtLine});
            }
        }
    }

    if (inMacroDef) {
        errors_.push_back({"unclosed_macro", "Missing MEND for MACRO starting at line " + std::to_string(macroStartLine), macroStartLine, 1});
    }

    std::ostringstream oss;
    for (size_t i = 0; i < outLines.size(); i++) {
        oss << outLines[i];
        if (i + 1 < outLines.size()) oss << "\n";
    }
    if (!outLines.empty()) oss << "\n";
    return oss.str();
}
