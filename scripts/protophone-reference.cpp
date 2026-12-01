// Research-only harness for comparing token IDs with the upstream MIT runtime.
#include <phonemis/protophone/protophone.h>
#include <algorithm>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
int main(int argc, char **argv) {
  if (argc != 2) return 2;
  phonemis::protophone::Protophone model(argv[1]);
  std::string line;
  while (std::getline(std::cin, line)) {
  std::vector<int64_t> ids;
  std::istringstream input(line);
  int id;
  while (input >> id) ids.push_back(id);
  if (ids.empty()) return 2;
  auto out = model.forward(ids);
  auto data = out.data().data();
  int prev = -1;
  for (size_t t = 0; t < out.shape()[0]; t++) {
    auto row = data + 116 * t;
    int current = std::max_element(row, row + 116) - row;
    if (current && current != prev) std::cout << current << ' ';
    prev = current;
  }
  std::cout << '\n';
  }
}
