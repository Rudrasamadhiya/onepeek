import 'dart:io';
import 'package:onepeek/src/cli.dart';
import 'package:onepeek/src/crawler.dart';

Future<void> main(List<String> args) async {
  try {
    exitCode = await run(args);
  } on OnepeekException catch (e) {
    stderr.writeln('Error: ${e.message}');
    exitCode = 1;
  }
}
