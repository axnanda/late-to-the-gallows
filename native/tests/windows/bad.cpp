// Not part of any program: thirteen things that clang takes and Microsoft's compiler does not. tools/check_windows.sh --self must find every one, else the check is blind.
struct S { int a, b; int c[3]; };
int one() { S s{.b = 1, .a = 2}; return s.a; }
int two(int n) { switch (n) { case 1 ... 5: return 1; } return 0; }
int three() { S s = (S){1, 2, {}}; return s.a; }
int four() { S s{.a = 1, 2}; return s.a; }
int five(int n) { return n ?: 3; }
int six() { S s{.c[1] = 4}; return s.c[1]; }
int seven(int n) { int a[n]; a[0] = 1; return a[0]; }
int eight() { return ({ 3; }); }
struct T { int n; int d[]; };
int nine(void* p) { return *(int*)(p + 4); }
void* ten() { l: return &&l; }
unsigned eleven = 0b101; auto twelve = [] { return 1i; };
