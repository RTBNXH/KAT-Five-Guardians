/*
 * KatScan matcher core - shared by scan.html and the headless test.
 * Expects a global `cv` (OpenCV.js) with its runtime initialized.
 *
 * Method: ORB features on the reference artwork, brute-force Hamming
 * matching with a Lowe ratio test against each camera frame, then a
 * RANSAC homography. The picture counts as recognized only when the
 * homography has enough inliers - random feature hits do not pass.
 */
(function (global) {
  'use strict';

  var ORB_FEATURES = 1500;
  var RATIO = 0.75;          // Lowe ratio test
  var MIN_GOOD = 22;         // good matches required before homography
  var MIN_INLIERS = 14;      // homography inliers required to call it found
  var MIN_INLIER_RATIO = 0.35;

  function makeOrb() {
    if (typeof cv.ORB_create === 'function') return cv.ORB_create(ORB_FEATURES);
    return new cv.ORB(ORB_FEATURES);
  }

  // grayMat: CV_8UC1 Mat of the reference artwork.
  function buildReference(grayMat) {
    var orb = makeOrb();
    var kps = new cv.KeyPointVector();
    var desc = new cv.Mat();
    var mask = new cv.Mat();
    orb.detectAndCompute(grayMat, mask, kps, desc);
    var points = [];
    for (var i = 0; i < kps.size(); i++) {
      var p = kps.get(i).pt;
      points.push({ x: p.x, y: p.y });
    }
    var model = {
      points: points,
      descriptors: desc, // kept alive; caller disposes via disposeReference
      width: grayMat.cols,
      height: grayMat.rows,
      featureCount: points.length
    };
    kps.delete(); mask.delete(); orb.delete();
    return model;
  }

  function disposeReference(model) {
    if (model && model.descriptors) { model.descriptors.delete(); model.descriptors = null; }
  }

  // grayMat: CV_8UC1 Mat of one camera frame (or test photo).
  // Returns { found, good, inliers, corners } - corners are in the
  // frame's own pixel coordinates, ordered TL, TR, BR, BL.
  function matchFrame(model, grayMat) {
    var out = { found: false, good: 0, inliers: 0, corners: null };
    if (!model || !model.descriptors || model.descriptors.rows === 0) return out;
    var orb = makeOrb();
    var kps = new cv.KeyPointVector();
    var desc = new cv.Mat();
    var mask0 = new cv.Mat();
    orb.detectAndCompute(grayMat, mask0, kps, desc);
    if (desc.rows < 2 || model.descriptors.rows < 2) {
      kps.delete(); desc.delete(); mask0.delete(); orb.delete();
      return out;
    }
    var matcher = new cv.BFMatcher(cv.NORM_HAMMING, false);
    var knn = new cv.DMatchVectorVector();
    matcher.knnMatch(model.descriptors, desc, knn, 2);
    var srcArr = [], dstArr = [], good = 0;
    for (var i = 0; i < knn.size(); i++) {
      var pair = knn.get(i);
      if (pair.size() < 2) continue;
      var m = pair.get(0), n = pair.get(1);
      if (m.distance < RATIO * n.distance) {
        good++;
        var rp = model.points[m.queryIdx];
        var fp = kps.get(m.trainIdx).pt;
        srcArr.push(rp.x, rp.y);
        dstArr.push(fp.x, fp.y);
      }
    }
    out.good = good;
    if (good >= MIN_GOOD) {
      var srcMat = cv.matFromArray(good, 1, cv.CV_32FC2, srcArr);
      var dstMat = cv.matFromArray(good, 1, cv.CV_32FC2, dstArr);
      var inlierMask = new cv.Mat();
      var H = cv.findHomography(srcMat, dstMat, cv.RANSAC, 5.0, inlierMask);
      if (H && !H.empty()) {
        var inliers = 0;
        for (var j = 0; j < inlierMask.rows; j++) if (inlierMask.data[j] === 1) inliers++;
        out.inliers = inliers;
        if (inliers >= MIN_INLIERS && inliers / good >= MIN_INLIER_RATIO) {
          var cornersMat = cv.matFromArray(4, 1, cv.CV_32FC2,
            [0, 0, model.width, 0, model.width, model.height, 0, model.height]);
          var warped = new cv.Mat();
          cv.perspectiveTransform(cornersMat, warped, H);
          var d = warped.data32F;
          out.corners = [
            { x: d[0], y: d[1] }, { x: d[2], y: d[3] },
            { x: d[4], y: d[5] }, { x: d[6], y: d[7] }
          ];
          out.found = true;
          cornersMat.delete(); warped.delete();
        }
      }
      if (H) H.delete();
      srcMat.delete(); dstMat.delete(); inlierMask.delete();
    }
    knn.delete(); matcher.delete();
    kps.delete(); desc.delete(); mask0.delete(); orb.delete();
    return out;
  }

  global.KatScan = {
    buildReference: buildReference,
    disposeReference: disposeReference,
    matchFrame: matchFrame,
    params: {
      ORB_FEATURES: ORB_FEATURES, RATIO: RATIO,
      MIN_GOOD: MIN_GOOD, MIN_INLIERS: MIN_INLIERS,
      MIN_INLIER_RATIO: MIN_INLIER_RATIO
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
