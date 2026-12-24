/*! Third-party code. Notices at /tools/client-licenses.txt */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// subsrt/lib/format/srt.js
var require_srt = __commonJS({
  "subsrt/lib/format/srt.js"(exports, module) {
    "use strict";
    var FORMAT_NAME = "srt";
    var helper = {
      toMilliseconds: function(s) {
        var match = /^\s*(\d{1,2}):(\d{1,2}):(\d{1,2})([.,](\d{1,3}))?\s*$/.exec(s);
        var hh = parseInt(match[1]);
        var mm = parseInt(match[2]);
        var ss = parseInt(match[3]);
        var ff = match[5] ? parseInt(match[5]) : 0;
        var ms = hh * 3600 * 1e3 + mm * 60 * 1e3 + ss * 1e3 + ff;
        return ms;
      },
      toTimeString: function(ms) {
        var hh = Math.floor(ms / 1e3 / 3600);
        var mm = Math.floor(ms / 1e3 / 60 % 60);
        var ss = Math.floor(ms / 1e3 % 60);
        var ff = Math.floor(ms % 1e3);
        var time = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss + "," + (ff < 100 ? "0" : "") + (ff < 10 ? "0" : "") + ff;
        return time;
      }
    };
    function parse(content, options) {
      var captions = [];
      var eol = options.eol || "\r\n";
      var parts = content.split(/\r?\n\s+\r?\n/g);
      for (var i = 0; i < parts.length; i++) {
        var regex = /^(\d+)\r?\n(\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?)\s*\-\-\>\s*(\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?)\r?\n([\s\S]*)(\r?\n)*$/gi;
        var match = regex.exec(parts[i]);
        if (match) {
          var caption = {};
          caption.type = "caption";
          caption.index = parseInt(match[1]);
          caption.start = helper.toMilliseconds(match[2]);
          caption.end = helper.toMilliseconds(match[4]);
          caption.duration = caption.end - caption.start;
          var lines = match[6].split(/\r?\n/);
          caption.content = lines.join(eol);
          caption.text = caption.content.replace(/\<[^\>]+\>/g, "").replace(/\{[^\}]+\}/g, "").replace(/\>\>\s*[^:]*:\s*/g, "");
          captions.push(caption);
          continue;
        }
        if (options.verbose) {
          console.log("WARN: Unknown part", parts[i]);
        }
      }
      return captions;
    }
    function build(captions, options) {
      var srt = "";
      var eol = options.eol || "\r\n";
      for (var i = 0; i < captions.length; i++) {
        var caption = captions[i];
        if (typeof caption.type === "undefined" || caption.type == "caption") {
          srt += (i + 1).toString() + eol;
          srt += helper.toTimeString(caption.start) + " --> " + helper.toTimeString(caption.end) + eol;
          srt += caption.text + eol;
          srt += eol;
          continue;
        }
        if (options.verbose) {
          console.log("SKIP:", caption);
        }
      }
      return srt;
    }
    function detect(content) {
      if (typeof content === "string") {
        if (/\d+\r?\n\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?\s*\-\-\>\s*\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?/g.test(content)) {
          return FORMAT_NAME;
        }
      }
    }
    module.exports = {
      name: FORMAT_NAME,
      helper,
      detect,
      parse,
      build
    };
  }
});

// subsrt/lib/format/vtt.js
var require_vtt = __commonJS({
  "subsrt/lib/format/vtt.js"(exports, module) {
    "use strict";
    var FORMAT_NAME = "vtt";
    var helper = {
      toMilliseconds: function(s) {
        var match = /^\s*(\d{1,2}:)?(\d{1,2}):(\d{1,2})([.,](\d{1,3}))?\s*$/.exec(s);
        var hh = match[1] ? parseInt(match[1].replace(":", "")) : 0;
        var mm = parseInt(match[2]);
        var ss = parseInt(match[3]);
        var ff = match[5] ? parseInt(match[5]) : 0;
        var ms = hh * 3600 * 1e3 + mm * 60 * 1e3 + ss * 1e3 + ff;
        return ms;
      },
      toTimeString: function(ms) {
        var hh = Math.floor(ms / 1e3 / 3600);
        var mm = Math.floor(ms / 1e3 / 60 % 60);
        var ss = Math.floor(ms / 1e3 % 60);
        var ff = Math.floor(ms % 1e3);
        var time = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss + "." + (ff < 100 ? "0" : "") + (ff < 10 ? "0" : "") + ff;
        return time;
      }
    };
    function parse(content, options) {
      var index = 1;
      var captions = [];
      var eol = options.eol || "\r\n";
      var parts = content.split(/\r?\n\s+\r?\n/);
      for (var i = 0; i < parts.length; i++) {
        var regex = /^([^\r\n]+\r?\n)?((\d{1,2}:)?\d{1,2}:\d{1,2}([.,]\d{1,3})?)\s*\-\-\>\s*((\d{1,2}:)?\d{1,2}:\d{1,2}([.,]\d{1,3})?)\r?\n([\s\S]*)(\r?\n)*$/gi;
        var match = regex.exec(parts[i]);
        if (match) {
          var caption = {};
          caption.type = "caption";
          caption.index = index++;
          if (match[1]) {
            caption.cue = match[1].replace(/[\r\n]*/gi, "");
          }
          caption.start = helper.toMilliseconds(match[2]);
          caption.end = helper.toMilliseconds(match[5]);
          caption.duration = caption.end - caption.start;
          var lines = match[8].split(/\r?\n/);
          caption.content = lines.join(eol);
          caption.text = caption.content.replace(/\<[^\>]+\>/g, "").replace(/\{[^\}]+\}/g, "");
          captions.push(caption);
          continue;
        }
        var meta = /^([A-Z]+)(\r?\n([\s\S]*))?$/.exec(parts[i]);
        if (!meta) {
          meta = /^([A-Z]+)\s+([^\r\n]*)?$/.exec(parts[i]);
        }
        if (meta) {
          var caption = {};
          caption.type = "meta";
          caption.name = meta[1];
          if (meta[3]) {
            caption.data = meta[3];
          }
          captions.push(caption);
          continue;
        }
        if (options.verbose) {
          console.log("WARN: Unknown part", parts[i]);
        }
      }
      return captions;
    }
    function build(captions, options) {
      var eol = options.eol || "\r\n";
      var content = "WEBVTT" + eol + eol;
      for (var i = 0; i < captions.length; i++) {
        var caption = captions[i];
        if (caption.type == "meta") {
          if (caption.name == "WEBVTT") continue;
          content += caption.name + eol;
          content += caption.data ? caption.data + eol : "";
          content += eol;
          continue;
        }
        if (typeof caption.type === "undefined" || caption.type == "caption") {
          content += (i + 1).toString() + eol;
          content += helper.toTimeString(caption.start) + " --> " + helper.toTimeString(caption.end) + eol;
          content += caption.text + eol;
          content += eol;
          continue;
        }
        if (options.verbose) {
          console.log("SKIP:", caption);
        }
      }
      return content;
    }
    function detect(content) {
      if (typeof content !== "string") {
        throw new Error("Expected string content!");
      }
      if (/^[\s\r\n]*WEBVTT\r?\n/g.test(content)) {
        return "vtt";
      }
    }
    module.exports = {
      name: FORMAT_NAME,
      helper,
      detect,
      parse,
      build
    };
  }
});

// subsrt/lib/format/sbv.js
var require_sbv = __commonJS({
  "subsrt/lib/format/sbv.js"(exports, module) {
    "use strict";
    var FORMAT_NAME = "sbv";
    var helper = {
      toMilliseconds: function(s) {
        var match = /^\s*(\d{1,2}):(\d{1,2}):(\d{1,2})([.,](\d{1,3}))?\s*$/.exec(s);
        var hh = parseInt(match[1]);
        var mm = parseInt(match[2]);
        var ss = parseInt(match[3]);
        var ff = match[5] ? parseInt(match[5]) : 0;
        var ms = hh * 3600 * 1e3 + mm * 60 * 1e3 + ss * 1e3 + ff;
        return ms;
      },
      toTimeString: function(ms) {
        var hh = Math.floor(ms / 1e3 / 3600);
        var mm = Math.floor(ms / 1e3 / 60 % 60);
        var ss = Math.floor(ms / 1e3 % 60);
        var ff = Math.floor(ms % 1e3);
        var time = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss + "." + (ff < 100 ? "0" : "") + (ff < 10 ? "0" : "") + ff;
        return time;
      }
    };
    function parse(content, options) {
      var captions = [];
      var eol = options.eol || "\r\n";
      var parts = content.split(/\r?\n\s+\r?\n/);
      for (var i = 0; i < parts.length; i++) {
        var regex = /^(\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?)\s*[,;]\s*(\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?)\r?\n([\s\S]*)(\r?\n)*$/gi;
        var match = regex.exec(parts[i]);
        if (match) {
          var caption = {};
          caption.type = "caption";
          caption.start = helper.toMilliseconds(match[1]);
          caption.end = helper.toMilliseconds(match[3]);
          caption.duration = caption.end - caption.start;
          var lines = match[5].split(/\[br\]|\r?\n/gi);
          caption.content = lines.join(eol);
          caption.text = caption.content.replace(/\>\>\s*[^:]+:\s*/g, "");
          captions.push(caption);
          continue;
        }
        if (options.verbose) {
          console.log("WARN: Unknown part", parts[i]);
        }
      }
      return captions;
    }
    function build(captions, options) {
      var content = "";
      var eol = options.eol || "\r\n";
      for (var i = 0; i < captions.length; i++) {
        var caption = captions[i];
        if (typeof caption.type === "undefined" || caption.type == "caption") {
          content += helper.toTimeString(caption.start) + "," + helper.toTimeString(caption.end) + eol;
          content += caption.text + eol;
          content += eol;
          continue;
        }
        if (options.verbose) {
          console.log("SKIP:", caption);
        }
      }
      return content;
    }
    function detect(content) {
      if (typeof content !== "string") {
        throw new Error("Expected string content!");
      }
      if (/\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?\s*[,;]\s*\d{1,2}:\d{1,2}:\d{1,2}([.,]\d{1,3})?/g.test(content)) {
        return "sbv";
      }
    }
    module.exports = {
      name: FORMAT_NAME,
      helper,
      detect,
      parse,
      build
    };
  }
});

// <stdin>
var import_srt = __toESM(require_srt());
var import_vtt = __toESM(require_vtt());
var import_sbv = __toESM(require_sbv());
var export_sbv = import_sbv.default;
var export_srt = import_srt.default;
var export_vtt = import_vtt.default;
export {
  export_sbv as sbv,
  export_srt as srt,
  export_vtt as vtt
};
