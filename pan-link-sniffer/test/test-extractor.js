const assert = require('assert');
const Extractor = require('../extractor');

console.log('Testing Extractor Module...\n');

// 1. Test Platform Identification
console.log('1. Testing Platform Identification');
assert.strictEqual(Extractor.identifyPlatform('https://pan.quark.cn/s/123456789abc').id, 'quark');
assert.strictEqual(Extractor.identifyPlatform('https://pan.baidu.com/s/1abcdef').id, 'baidu');
assert.strictEqual(Extractor.identifyPlatform('https://yun.baidu.com/s/1abcdef').id, 'baidu');
assert.strictEqual(Extractor.identifyPlatform('https://pan.baidu.com/share/init?surl=abcdef').id, 'baidu');
assert.strictEqual(Extractor.identifyPlatform('https://www.alipan.com/s/abcdef123').id, 'aliyun');
assert.strictEqual(Extractor.identifyPlatform('https://aliyundrive.com/s/abcdef123').id, 'aliyun');
assert.strictEqual(Extractor.identifyPlatform('https://pan.xunlei.com/s/abcdef123').id, 'xunlei');
assert.strictEqual(Extractor.identifyPlatform('https://cloud.189.cn/t/abcdef123').id, 'tianyi');
assert.strictEqual(Extractor.identifyPlatform('https://caiyun.139.com/w/#/detail/12345').id, 'caiyun');
assert.strictEqual(Extractor.identifyPlatform('https://115.com/s/123456').id, '115');
assert.strictEqual(Extractor.identifyPlatform('https://wwx.lanzoux.com/b012345').id, 'lanzou');
assert.strictEqual(Extractor.identifyPlatform('https://drive.uc.cn/s/123456').id, 'uc');
assert.strictEqual(Extractor.identifyPlatform('https://share.weiyun.com/123456').id, 'weiyun');
console.log('  ✓ Platform identification passed');

// 2. Test URL Unwrapping
console.log('\n2. Testing Redirect URL Unwrapping');
const zhihuUrl = 'https://link.zhihu.com/?target=https%3A%2F%2Fpan.quark.cn%2Fs%2Fabc12345';
assert.strictEqual(Extractor.unwrapRedirectUrl(zhihuUrl), 'https://pan.quark.cn/s/abc12345');

const csdnUrl = 'https://link.csdn.net/?target=https%3A%2F%2Fpan.baidu.com%2Fs%2F1A2b3C';
assert.strictEqual(Extractor.unwrapRedirectUrl(csdnUrl), 'https://pan.baidu.com/s/1A2b3C');

const qqUrl = 'https://c.pc.qq.com/middlem.html?pfurl=https%3A%2F%2Fwww.alipan.com%2Fs%2Fxyz789';
assert.strictEqual(Extractor.unwrapRedirectUrl(qqUrl), 'https://www.alipan.com/s/xyz789');
console.log('  ✓ Redirect unwrapping passed');

// 3. Test Extraction Code Detection
console.log('\n3. Testing Extraction Code Detection');
assert.strictEqual(
  Extractor.findExtractionCode('https://pan.baidu.com/s/123456', '链接: https://pan.baidu.com/s/123456 提取码: a1b2 复制这段内容'),
  'a1b2'
);
assert.strictEqual(
  Extractor.findExtractionCode('https://pan.quark.cn/s/abcdef', '夸克链接：https://pan.quark.cn/s/abcdef 提取码：8888'),
  '8888'
);
assert.strictEqual(
  Extractor.findExtractionCode('https://www.alipan.com/s/xyz', '阿里云盘 访问码: 9999 下载'),
  '9999'
);
assert.strictEqual(
  Extractor.findExtractionCode('https://pan.baidu.com/s/123456', '密码：abcd【失效不补】'),
  'abcd'
);
assert.strictEqual(
  Extractor.findExtractionCode('https://pan.baidu.com/s/123456?pwd=k5p9', ''),
  'k5p9'
);
assert.strictEqual(
  Extractor.findExtractionCode('https://wwx.lanzoux.com/abc', '蓝奏密码: 1234'),
  '1234'
);
console.log('  ✓ Extraction code detection passed');

// 4. Test Text Extraction with multiple links
console.log('\n4. Testing Text Extraction with Multiple Formats');
const sampleText = `
这里分享几个实用网盘资源：
1. 夸克网盘资源
链接：https://pan.quark.cn/s/987654321 提取码: 4321。欢迎转存！

2. 百度网盘合集
百度云链接: https://pan.baidu.com/s/1_SampleBaiduLink 提取码：abcd (永久有效)

3. 阿里云盘原画
https://www.alipan.com/s/AliyunDriveKey 密码: 8888

4. 纯域名无协议
pan.quark.cn/s/noProtocalKey 提取码: 6666
`;

const extracted = Extractor.extractFromText(sampleText, '测试页面');
console.log(`  Found ${extracted.length} links`);
assert.strictEqual(extracted.length, 4);

const quarkItem = extracted.find(x => x.url.includes('987654321'));
assert.ok(quarkItem);
assert.strictEqual(quarkItem.platform, 'quark');
assert.strictEqual(quarkItem.code, '4321');
assert.ok(quarkItem.directUrl.includes('pwd=4321'));

const baiduItem = extracted.find(x => x.url.includes('1_SampleBaiduLink'));
assert.ok(baiduItem);
assert.strictEqual(baiduItem.platform, 'baidu');
assert.strictEqual(baiduItem.code, 'abcd');
assert.strictEqual(baiduItem.directUrl, 'https://pan.baidu.com/s/1_SampleBaiduLink?pwd=abcd');

const aliyunItem = extracted.find(x => x.url.includes('AliyunDriveKey'));
assert.ok(aliyunItem);
assert.strictEqual(aliyunItem.platform, 'aliyun');
assert.strictEqual(aliyunItem.code, '8888');

const noProtoItem = extracted.find(x => x.url.includes('noProtocalKey'));
assert.ok(noProtoItem);
assert.strictEqual(noProtoItem.url, 'https://pan.quark.cn/s/noProtocalKey');
assert.strictEqual(noProtoItem.code, '6666');

console.log('  ✓ Text extraction passed');

// 5. Test Mock DOM Extraction
console.log('\n5. Testing Mock DOM Extraction');
const mockDoc = {
  title: '某电影资源论坛',
  body: {
    innerText: '【经典电影】阿凡达2 夸克网盘：https://pan.quark.cn/s/avatar2quark 提取码：9999\n'
  },
  querySelectorAll: function(selector) {
    if (selector === 'a[href]') {
      return [
        {
          getAttribute: (attr) => attr === 'href' ? 'https://link.zhihu.com/?target=https%3A%2F%2Fpan.baidu.com%2Fs%2F1BaiduAvatar%3Fpwd%3D8888' : null,
          textContent: '百度网盘下载',
          nextSibling: { textContent: ' 提取码：8888' },
          parentElement: {
            textContent: '阿凡达2 高清 百度网盘下载 提取码：8888',
            parentElement: null
          }
        }
      ];
    }
    return [];
  }
};

const domExtracted = Extractor.extractFromDOM(mockDoc);
console.log(`  Found ${domExtracted.length} links from DOM`);
assert.strictEqual(domExtracted.length, 2);

const domBaidu = domExtracted.find(x => x.platform === 'baidu');
assert.ok(domBaidu);
assert.strictEqual(domBaidu.code, '8888');
assert.strictEqual(domBaidu.directUrl, 'https://pan.baidu.com/s/1BaiduAvatar?pwd=8888');

const domQuark = domExtracted.find(x => x.platform === 'quark');
assert.ok(domQuark);
assert.strictEqual(domQuark.code, '9999');
assert.strictEqual(domQuark.directUrl, 'https://pan.quark.cn/s/avatar2quark?pwd=9999');

console.log('  ✓ Mock DOM extraction passed');

console.log('\nAll Extractor unit tests PASSED successfully!\n');
