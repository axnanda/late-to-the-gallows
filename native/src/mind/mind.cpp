// The order inside mind: ways that are ready, what can be sensed now, WARDEN, the people, new questions for ways.
#include "inner.h"
namespace mind {
void menShow();
void start() { navStart(); wardenStart(); senseStart(); menStart(); ownGraph(); }
void step() { navBegin(); senseShare(); senseStep(); wardenStep(); menStep(); menShow(); navEnd(); }
void save(Out& o) { wardenSave(o); menSave(o); } void load(In& i) { wardenLoad(i); menLoad(i); }
}
