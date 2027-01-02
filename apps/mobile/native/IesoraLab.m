// Internal edition only. No global protocol registration or system trust changes.
#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <React/RCTHTTPRequestHandler.h>

@interface IesoraLabProtocol : NSURLProtocol <NSURLSessionDataDelegate>
@property(nonatomic, strong) NSURLSession *transport;
@property(atomic, assign) BOOL stopped;
@end

@implementation IesoraLabProtocol
+ (void)load {
  RCTSetCustomNSURLSessionConfigurationProvider(^NSURLSessionConfiguration *{
    NSURLSessionConfiguration *c = NSURLSessionConfiguration.defaultSessionConfiguration;
    c.protocolClasses = [@[IesoraLabProtocol.class] arrayByAddingObjectsFromArray:c.protocolClasses ?: @[]];
    c.HTTPCookieStorage = NSHTTPCookieStorage.sharedHTTPCookieStorage;
    c.HTTPShouldSetCookies = YES;
    return c;
  });
}

+ (BOOL)canInitWithRequest:(NSURLRequest *)request {
  NSURL *url = request.URL;
  NSDictionary *info = NSBundle.mainBundle.infoDictionary;
  return [url.scheme isEqualToString:@"https"] && [url.port isEqual:info[@"IesoraLabPort"]]
      && [info[@"IesoraLabHosts"] containsObject:url.host]
      && ([url.path isEqualToString:@"/pair"] || [url.path hasPrefix:@"/p/"]);
}

+ (NSURLRequest *)canonicalRequestForRequest:(NSURLRequest *)request {
  return request;
}

- (void)startLoading {
  NSURLSessionConfiguration *config = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  config.HTTPCookieStorage = NSHTTPCookieStorage.sharedHTTPCookieStorage;
  config.HTTPShouldSetCookies = YES;
  config.timeoutIntervalForRequest = 30;
  self.transport = [NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:nil];
  [[self.transport dataTaskWithRequest:self.request] resume];
}

- (void)stopLoading {
  self.stopped = YES;
  [self.transport invalidateAndCancel];
  self.transport = nil;
}

- (void)URLSession:(NSURLSession *)session didReceiveChallenge:(NSURLAuthenticationChallenge *)challenge
 completionHandler:(void (^)(NSURLSessionAuthChallengeDisposition, NSURLCredential *))completion {
  NSURLProtectionSpace *space = challenge.protectionSpace;
  SecTrustRef trust = space.serverTrust;
  BOOL valid = NO;
  if ([space.authenticationMethod isEqualToString:NSURLAuthenticationMethodServerTrust] &&
      trust && [space.host isEqualToString:self.request.URL.host] && space.port == self.request.URL.port.integerValue) {
    NSURL *url = [NSBundle.mainBundle URLForResource:@"iesora-lab" withExtension:@"cer"];
    NSData *der = url ? [NSData dataWithContentsOfURL:url] : nil;
    SecCertificateRef cert = der ? SecCertificateCreateWithData(NULL, (__bridge CFDataRef)der) : NULL;
    if (cert) {
      // Preserve the system's HTTPS hostname and expiration checks. Restrict anchors to this CA.
      valid = SecTrustSetAnchorCertificates(trust, (__bridge CFArrayRef)@[(__bridge id)cert]) == errSecSuccess
           && SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess
           && SecTrustEvaluateWithError(trust, NULL);
      CFRelease(cert);
    }
  }
  if (valid) completion(NSURLSessionAuthChallengeUseCredential, [NSURLCredential credentialForTrust:trust]);
  else completion(NSURLSessionAuthChallengeCancelAuthenticationChallenge, nil);
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
 willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
 completionHandler:(void (^)(NSURLRequest *))completion {
  completion(nil);
}

- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task
 didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion {
  if (!self.stopped) [self.client URLProtocol:self didReceiveResponse:response cacheStoragePolicy:NSURLCacheStorageNotAllowed];
  completion(self.stopped ? NSURLSessionResponseCancel : NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data {
  if (!self.stopped) [self.client URLProtocol:self didLoadData:data];
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
  if (!self.stopped) {
    if (error) [self.client URLProtocol:self didFailWithError:error];
    else [self.client URLProtocolDidFinishLoading:self];
  }
  [session finishTasksAndInvalidate];
  self.transport = nil;
}
@end
