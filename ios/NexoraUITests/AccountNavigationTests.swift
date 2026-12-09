import XCTest

final class AccountNavigationTests: XCTestCase {
    func testSignedOutNavigation() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.textFields["account.identifier"].waitForExistence(timeout:30), app.debugDescription)
        XCTAssertEqual(app.webViews.count, 0)
        app.segmentedControls.buttons["Criar conta"].tap()
        XCTAssertTrue(app.textFields["account.displayName"].exists)
        app.segmentedControls.buttons["Entrar"].tap()
        app.buttons["Esqueci minha senha"].tap()
        XCTAssertTrue(app.textFields["E-mail da conta"].waitForExistence(timeout:5))
    }
}
